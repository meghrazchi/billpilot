package com.billpilot.audit

import com.billpilot.accounts.Account
import com.billpilot.categories.Category
import com.billpilot.invoices.Invoice
import com.billpilot.shared.audit.Audited
import com.billpilot.shared.security.emailClaim
import com.fasterxml.jackson.databind.ObjectMapper
import jakarta.annotation.PostConstruct
import jakarta.persistence.EntityManagerFactory
import org.hibernate.engine.spi.SessionFactoryImplementor
import org.hibernate.event.service.spi.EventListenerRegistry
import org.hibernate.event.spi.EventType
import org.hibernate.event.spi.PostDeleteEvent
import org.hibernate.event.spi.PostDeleteEventListener
import org.hibernate.event.spi.PostInsertEvent
import org.hibernate.event.spi.PostInsertEventListener
import org.hibernate.event.spi.PostUpdateEvent
import org.hibernate.event.spi.PostUpdateEventListener
import org.hibernate.persister.entity.EntityPersister
import org.hibernate.proxy.HibernateProxy
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Component
import java.math.BigDecimal
import java.util.UUID

/**
 * Writes a history entry for every change to an [Audited] entity. It listens to Hibernate, so no
 * service can forget it, and uses the connection of the running transaction, so the entry is
 * committed or rolled back together with the change.
 *
 * Hibernate must not be used while it is writing, which is why everything here is plain SQL.
 */
@Component
class AuditRecorder(
    private val entityManagerFactory: EntityManagerFactory,
    private val jdbcTemplate: JdbcTemplate,
    private val objectMapper: ObjectMapper
) : PostInsertEventListener, PostUpdateEventListener, PostDeleteEventListener {
    @PostConstruct
    fun register() {
        val registry = entityManagerFactory.unwrap(SessionFactoryImplementor::class.java)
            .serviceRegistry.requireService(EventListenerRegistry::class.java)
        registry.appendListeners(EventType.POST_INSERT, this)
        registry.appendListeners(EventType.POST_UPDATE, this)
        registry.appendListeners(EventType.POST_DELETE, this)
    }

    override fun requiresPostCommitHandling(persister: EntityPersister): Boolean = false

    override fun onPostInsert(event: PostInsertEvent) =
        record(AuditAction.CREATED, event.entity, event.id, event.persister, before = null, after = event.state)

    override fun onPostUpdate(event: PostUpdateEvent) =
        record(AuditAction.UPDATED, event.entity, event.id, event.persister, before = event.oldState, after = event.state)

    override fun onPostDelete(event: PostDeleteEvent) =
        record(AuditAction.DELETED, event.entity, event.id, event.persister, before = event.deletedState, after = null)

    private fun record(
        action: AuditAction,
        entity: Any,
        id: Any,
        persister: EntityPersister,
        before: Array<out Any?>?,
        after: Array<out Any?>?
    ) {
        if (entity !is Audited || !entity.isAudited()) return
        val changes = entity.auditFields().mapNotNull { field ->
            val index = persister.propertyNames.indexOf(field.property)
            check(index >= 0) { "${persister.entityName} has no property ${field.property}" }
            val from = before?.get(index)?.let(field.read).display()
            val to = after?.get(index)?.let(field.read).display()
            if (from == to) null else AuditChange(field.name, from, to)
        }
        if (action == AuditAction.UPDATED && changes.isEmpty()) return

        val workspace = (after ?: before)!![persister.propertyNames.indexOf("workspace")]
        val workspaceId = identifierOf(workspace!!)
        val jwt = SecurityContextHolder.getContext().authentication?.principal as? Jwt
        jdbcTemplate.update(
            """
            insert into audit_entries
                (workspace_id, actor_subject, actor_email, action, entity_type, entity_id, label, changes)
            values (?, ?, coalesce(?, (
                select email from workspace_memberships where workspace_id = ? and user_subject = ?
            )), ?, ?, ?, ?, ?::jsonb)
            """,
            workspaceId, jwt?.subject, jwt?.emailClaim(), workspaceId, jwt?.subject,
            action.name, entity.auditType().name, id, entity.auditLabel(::nameOf).take(MAX_LENGTH),
            objectMapper.writeValueAsString(changes)
        )
    }

    private fun Any?.display(): String? = when (this) {
        null -> null
        is BigDecimal -> stripTrailingZeros().let { if (it.scale() < 2) it.setScale(2) else it }.toPlainString()
        is Account, is Category, is Invoice, is HibernateProxy -> nameOf(this)
        else -> toString().take(MAX_LENGTH).takeIf { it.isNotBlank() }
    }

    private fun nameOf(related: Any?): String? {
        val proxy = (related as? HibernateProxy)?.hibernateLazyInitializer
        val entity = if (proxy == null) related else if (proxy.isUninitialized) null else proxy.implementation
        return when (entity) {
            is Account -> entity.name
            is Category -> entity.name
            is Invoice -> entity.customerName
            else -> proxy?.let {
                val (table, column) = NAMES[it.persistentClass] ?: error("No name known for ${it.entityName}")
                jdbcTemplate.queryForList("select $column from $table where id = ?", String::class.java, it.identifier)
                    .firstOrNull()
            }
        }
    }

    private fun identifierOf(entity: Any): UUID =
        entityManagerFactory.persistenceUnitUtil.getIdentifier(entity) as UUID

    private companion object {
        const val MAX_LENGTH = 500
        val NAMES = mapOf(
            Account::class.java to ("accounts" to "name"),
            Category::class.java to ("categories" to "name"),
            Invoice::class.java to ("invoices" to "customer_name")
        )
    }
}
