package com.billpilot.invoices

import com.billpilot.transactions.TransactionGuard
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Component
import org.springframework.web.server.ResponseStatusException
import java.util.UUID

/** Keeps what an invoice shows as paid in step with the money booked on the account. */
@Component
class InvoicePaymentGuard(private val paymentRepository: InvoicePaymentRepository) : TransactionGuard {
    override fun requireChangeable(transactionIds: Collection<UUID>) {
        if (transactionIds.isNotEmpty() && paymentRepository.existsByTransactionIdIn(transactionIds)) {
            throw ResponseStatusException(
                HttpStatus.CONFLICT,
                "This transaction belongs to an invoice payment. Remove the payment on the invoice instead."
            )
        }
    }
}
