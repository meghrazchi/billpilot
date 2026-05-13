package com.billpilot.reports

import com.billpilot.shared.tenancy.WorkspaceAccessService
import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionRepository
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import java.time.LocalDate
import java.util.UUID

@Service
class ReportTransactionScopeService(
    private val transactionRepository: TransactionRepository,
    private val workspaceAccessService: WorkspaceAccessService
) {
    fun scopedTransactions(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<Transaction> {
        requireMembership(jwt, workspaceId)
        val normalizedCurrency = currency?.trim()?.uppercase()?.takeIf { it.isNotBlank() }
        val normalizedMember = member?.trim()?.takeIf { it.isNotBlank() }
        return transactionRepository.findReportTransactions(workspaceId)
            .filter { !it.date.isBefore(from) && !it.date.isAfter(to) }
            .filter { accountId == null || it.account.id == accountId || it.destinationAccount?.id == accountId }
            .filter { categoryId == null || it.category?.id == categoryId }
            .filter { normalizedCurrency == null || it.currency.equals(normalizedCurrency, ignoreCase = true) }
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
    }

    fun requireMembership(jwt: Jwt, workspaceId: UUID) {
        workspaceAccessService.requireMembership(jwt, workspaceId)
    }
}
