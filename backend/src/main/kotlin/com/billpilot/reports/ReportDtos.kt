package com.billpilot.reports

import java.math.BigDecimal

data class MonthlyIncomeExpenseResponse(
    val month: String,
    val income: BigDecimal,
    val expenses: BigDecimal,
    val net: BigDecimal
)

data class SpendingByCategoryResponse(
    val categoryId: String,
    val categoryName: String,
    val amount: BigDecimal,
    val percent: Int
)

data class CashFlowResponse(
    val date: String,
    val inflow: BigDecimal,
    val outflow: BigDecimal,
    val net: BigDecimal
)

data class TopCustomerResponse(
    val customerId: String,
    val customerName: String,
    val revenue: BigDecimal,
    val paidAmount: BigDecimal
)

data class UnpaidInvoiceResponse(
    val invoiceId: String,
    val customerName: String,
    val dueDate: String,
    val amount: BigDecimal,
    val status: String
)
