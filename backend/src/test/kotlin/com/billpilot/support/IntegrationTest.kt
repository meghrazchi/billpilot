package com.billpilot.support

import com.billpilot.accounts.AccountRepository
import com.billpilot.categories.CategoryRepository
import com.billpilot.categories.CategoryType
import com.billpilot.workspaces.WorkspaceMembership
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.billpilot.workspaces.WorkspaceRepository
import com.billpilot.workspaces.WorkspaceRole
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.ResultActions
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request
import org.testcontainers.containers.PostgreSQLContainer
import java.math.BigDecimal
import java.util.UUID

/** Uses a container, unless SPRING_DATASOURCE_URL points to an existing empty database. */
@TestConfiguration(proxyBeanMethods = false)
@ConditionalOnExpression("'\${SPRING_DATASOURCE_URL:}' == ''")
class PostgresTestConfiguration {
    @Bean
    @ServiceConnection
    fun postgres(): PostgreSQLContainer<*> = PostgreSQLContainer("postgres:16-alpine")
}

/**
 * Starts the whole application against PostgreSQL with the real migrations. Tests are not wrapped in
 * a transaction, because many of them check what is really committed. Each one creates its own
 * workspace, so they do not see each other's data.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(PostgresTestConfiguration::class)
abstract class IntegrationTest {
    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var objectMapper: ObjectMapper
    @Autowired lateinit var workspaceRepository: WorkspaceRepository
    @Autowired lateinit var membershipRepository: WorkspaceMembershipRepository
    @Autowired lateinit var accountRepository: AccountRepository
    @Autowired lateinit var categoryRepository: CategoryRepository

    data class User(val subject: String, val email: String, val emailVerified: Boolean? = true)

    fun newUser(name: String = "user", emailVerified: Boolean? = true): User {
        val unique = UUID.randomUUID().toString().take(8)
        return User("auth0|$name-$unique", "$name-$unique@example.com", emailVerified)
    }

    fun User.token() = jwt().jwt { token ->
        token.subject(subject).claim("https://billpilot.com/email", email)
        emailVerified?.let { token.claim("https://billpilot.com/email_verified", it) }
    }

    fun call(method: HttpMethod, path: String, user: User, workspaceId: UUID? = null, body: Any? = null): ResultActions {
        val builder = request(method, path).with(user.token())
        workspaceId?.let { builder.header("X-Workspace-Id", it) }
        body?.let { builder.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(it)) }
        return mockMvc.perform(builder)
    }

    fun ResultActions.json(): JsonNode = objectMapper.readTree(andReturn().response.contentAsString)
    fun JsonNode.uuid(field: String = "id"): UUID = UUID.fromString(get(field).asText())

    fun createWorkspace(owner: User): UUID =
        call(HttpMethod.POST, "/api/workspaces", owner, body = mapOf("name" to "Workspace")).json().uuid()

    fun addMember(workspaceId: UUID, user: User, role: WorkspaceRole): UUID =
        membershipRepository.save(
            WorkspaceMembership(
                workspace = workspaceRepository.findById(workspaceId).orElseThrow(),
                userSubject = user.subject,
                email = user.email,
                role = role
            )
        ).id!!

    fun createAccount(user: User, workspaceId: UUID, balance: String = "100.00", currency: String = "EUR"): UUID =
        call(
            HttpMethod.POST, "/api/accounts", user, workspaceId,
            mapOf("name" to "Account", "type" to "BANK_ACCOUNT", "currency" to currency, "openingBalance" to balance)
        ).json().uuid()

    fun expenseCategory(workspaceId: UUID): UUID =
        categoryRepository.findByWorkspaceIdOrderByTypeAscNameAsc(workspaceId).first { it.type == CategoryType.EXPENSE }.id!!

    fun balance(accountId: UUID): BigDecimal = accountRepository.findById(accountId).orElseThrow().currentBalance

    fun expense(accountId: UUID, categoryId: UUID, amount: String) = mapOf(
        "accountId" to accountId, "type" to "EXPENSE", "categoryId" to categoryId, "amount" to amount, "date" to "2026-01-15"
    )
}
