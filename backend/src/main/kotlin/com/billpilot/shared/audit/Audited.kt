package com.billpilot.shared.audit

enum class AuditedType {
    ACCOUNT, BUDGET, CATEGORY, INVITATION, INVOICE, MEMBER, PAYMENT, RECURRING_RULE, TRANSACTION
}

/**
 * A property of an entity that appears in the history under [name]. [read] turns the stored value
 * into the one that is shown.
 */
class AuditField(val property: String, val name: String = property, val read: (Any?) -> Any? = { it })

/**
 * An entity whose changes are recorded in the workspace history. It needs a `workspace` property.
 * Implementing this is all it takes: the recorder sees every insert, update and delete.
 */
interface Audited {
    fun auditType(): AuditedType

    /** Leave out values that other records already explain, such as an account balance. */
    fun auditFields(): List<AuditField>

    /**
     * How people recognise the record. Related records may not be loaded, so pass them to [nameOf]
     * instead of reading their properties.
     */
    fun auditLabel(nameOf: (Any?) -> String?): String

    fun isAudited(): Boolean = true
}

fun auditFields(vararg properties: String): List<AuditField> = properties.map { AuditField(it) }
