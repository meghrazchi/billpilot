package com.billpilot.reports

import com.billpilot.accounts.AccountRepository
import com.billpilot.budgets.BudgetRepository
import com.billpilot.recurringpayments.InvoiceTemplate
import com.billpilot.recurringpayments.RecurringTargetType
import com.billpilot.transactions.Transaction
import com.billpilot.transactions.TransactionRepository
import com.billpilot.transactions.TransactionType
import com.billpilot.workspaces.InvitationStatus
import com.billpilot.workspaces.WorkspaceInvitationRepository
import com.billpilot.workspaces.WorkspaceMembershipRepository
import com.billpilot.recurringpayments.RecurringRuleRepository
import com.fasterxml.jackson.databind.ObjectMapper
import org.springframework.http.HttpStatus
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.UUID
import kotlin.math.pow
import kotlin.math.sqrt

@Service
@Transactional(readOnly = true)
class ReportService(
    private val transactionRepository: TransactionRepository,
    private val reportTransactionScopeService: ReportTransactionScopeService,
    private val membershipRepository: WorkspaceMembershipRepository,
    private val invitationRepository: WorkspaceInvitationRepository,
    private val accountRepository: AccountRepository,
    private val budgetRepository: BudgetRepository,
    private val recurringRuleRepository: RecurringRuleRepository,
    private val objectMapper: ObjectMapper
) {
    fun incomeExpense(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<MonthlyIncomeExpenseResponse> {
        val transactions = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
        val start = YearMonth.from(from)
        val end = YearMonth.from(to)
        return generateSequence(start) { it.plusMonths(1) }
            .takeWhile { !it.isAfter(end) }
            .map { month ->
                val monthly = transactions.filter { YearMonth.from(it.date) == month }
                val income = monthly.sumByType(TransactionType.INCOME)
                val expenses = monthly.sumByType(TransactionType.EXPENSE)
                MonthlyIncomeExpenseResponse(
                    month = month.toString(),
                    income = income,
                    expenses = expenses,
                    net = income.subtract(expenses).money()
                )
            }
            .toList()
    }

    fun spendingByCategory(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<SpendingByCategoryResponse> {
        val expenses = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
            .filter { it.type == TransactionType.EXPENSE && it.category != null }
        val total = expenses.sumOf { it.amount }.money()
        return expenses
            .groupBy { it.category!! }
            .map { (category, transactions) ->
                val amount = transactions.sumOf { it.amount }.money()
                SpendingByCategoryResponse(
                    categoryId = category.id.toString(),
                    categoryName = category.name,
                    amount = amount,
                    percent = if (total > BigDecimal.ZERO) amount.multiply(BigDecimal(100)).divide(total, 0, RoundingMode.HALF_UP).toInt() else 0
                )
            }
            .sortedByDescending { it.amount }
    }

    fun cashFlow(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<CashFlowResponse> =
        reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
            .groupBy { it.date }
            .toSortedMap()
            .map { (date, transactions) ->
                val inflow = transactions.sumByType(TransactionType.INCOME)
                val outflow = transactions.sumByType(TransactionType.EXPENSE)
                CashFlowResponse(
                    date = date.toString(),
                    inflow = inflow,
                    outflow = outflow,
                    net = inflow.subtract(outflow).money()
                )
            }

    fun topCustomers(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<TopCustomerResponse> {
        val transactions = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
        val income = transactions.filter { it.type == TransactionType.INCOME }
        return income
            .groupBy { merchantKey(it) }
            .map { (customerName, txns) ->
                val revenue = txns.sumOf { it.amount }.money()
                TopCustomerResponse(
                    customerId = customerName.lowercase().replace(Regex("[^a-z0-9]+"), "-"),
                    customerName = customerName,
                    revenue = revenue,
                    paidAmount = revenue
                )
            }
            .sortedByDescending { it.revenue }
            .take(20)
    }

    fun unpaidInvoices(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): List<UnpaidInvoiceResponse> {
        reportTransactionScopeService.requireMembership(jwt, workspaceId)
        return invoiceSnapshots(workspaceId, from, to, currency, member)
            .filter { it.dueDate in from..to }
            .map { invoice ->
                UnpaidInvoiceResponse(
                    invoiceId = invoice.id,
                    customerName = invoice.customerName,
                    dueDate = invoice.dueDate.toString(),
                    amount = invoice.amount,
                    status = invoice.status
                )
            }
            .sortedBy { it.dueDate }
    }

    fun insights(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): ReportInsightsResponse {
        val transactions = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
        val months = monthRange(from, to)
        val incomeTransactions = transactions.filter { it.type == TransactionType.INCOME }
        val expenseTransactions = transactions.filter { it.type == TransactionType.EXPENSE }
        val transferTransactions = transactions.filter { it.type == TransactionType.TRANSFER }
        val totalIncome = incomeTransactions.sumOf { it.amount }.money()
        val totalExpense = expenseTransactions.sumOf { it.amount }.money()
        val net = totalIncome.subtract(totalExpense).money()
        val savingsRate = ratioPercent(net, totalIncome)

        val recurringExpense = expenseTransactions
            .filter { it.createdBy.startsWith("recurring-rule:") }
            .sumOf { it.amount }
            .money()
        val oneTimeExpense = totalExpense.subtract(recurringExpense).money()
        val recurringPercent = ratioPercent(recurringExpense, totalExpense)

        val attachmentCount = transactions.count { !it.attachmentUrl.isNullOrBlank() }
        val attachmentCoveragePercent = ratioPercent(
            BigDecimal(attachmentCount),
            BigDecimal(transactions.size)
        )
        val transactions = reportTransactionScopeService.scopedTransactions(
            jwt,
            workspaceId,
            from,
            to,
            accountId,
            categoryId,
            currency,
            member
        )
        val months = monthRange(from, to)
        val incomeTransactions = transactions.filter { it.type == TransactionType.INCOME }
        val expenseTransactions = transactions.filter { it.type == TransactionType.EXPENSE }
        val transferTransactions = transactions.filter { it.type == TransactionType.TRANSFER }
        val totalIncome = incomeTransactions.sumOf { it.amount }.money()
        val totalExpense = expenseTransactions.sumOf { it.amount }.money()
        val net = totalIncome.subtract(totalExpense).money()
        val savingsRate = ratioPercent(net, totalIncome)

        val recurringExpense = expenseTransactions
            .filter { it.createdBy.startsWith("recurring-rule:") }
            .sumOf { it.amount }
            .money()
        val oneTimeExpense = totalExpense.subtract(recurringExpense).money()
        val recurringPercent = ratioPercent(recurringExpense, totalExpense)

        val attachmentCount = transactions.count { !it.attachmentUrl.isNullOrBlank() }
        val attachmentCoveragePercent = ratioPercent(
            BigDecimal(attachmentCount),
            BigDecimal(transactions.size)
        )

        val savingsRateSeries = months.map { month ->
            val monthly = transactions.filter { YearMonth.from(it.date) == month }
            val income = monthly.filter { it.type == TransactionType.INCOME }.sumOf { it.amount }.money()
            val expenses = monthly.filter { it.type == TransactionType.EXPENSE }.sumOf { it.amount }.money()
            val monthlyNet = income.subtract(expenses).money()
            SavingsRatePointResponse(
                month = month.toString(),
                savingsRatePercent = ratioPercent(monthlyNet, income)
            )
        }

        val targetMonth = YearMonth.from(to)
        val allBudgets = budgetRepository.findByWorkspaceIdOrderByYearAscMonthAsc(workspaceId)
        val budgetsByMonth = allBudgets.groupBy { YearMonth.of(it.year, it.month) }
        val fallbackMonth = when {
            budgetsByMonth.containsKey(targetMonth) -> targetMonth
            else -> budgetsByMonth.keys
                .filter { !it.isAfter(targetMonth) }
                .maxOrNull()
                ?: budgetsByMonth.keys.maxOrNull()
        }

        val spentByCategoryByMonth = transactions
            .filter { it.type == TransactionType.EXPENSE && it.category != null }
            .groupBy { YearMonth.from(it.date) to it.category!! }
            .mapValues { (_, txns) -> txns.sumOf { it.amount }.money() }

        val budgetVariance = fallbackMonth?.let { sourceMonth ->
            budgetsByMonth[sourceMonth].orEmpty().map { budget ->
                val actual = spentByCategoryByMonth[sourceMonth to budget.category] ?: BigDecimal.ZERO.setScale(2)
                val planned = budget.plannedAmount.money()
                val variance = actual.subtract(planned).money()
                BudgetVarianceResponse(
                    categoryId = budget.category.id.toString(),
                    categoryName = budget.category.name,
                    planned = planned,
                    actual = actual,
                    variance = variance,
                    variancePercent = ratioPercent(variance, planned)
                )
            }
        } ?: emptyList()

        val budgetVarianceMonthly = months.map { month ->
            val monthBudgets = budgetsByMonth[month].orEmpty()
            val planned = monthBudgets.sumOf { it.plannedAmount }.money()
            val actual = spentByCategoryByMonth
                .filterKeys { (bucketMonth, _) -> bucketMonth == month }
                .values
                .fold(BigDecimal.ZERO.setScale(2), BigDecimal::add)
                .money()
            BudgetVarianceMonthlyResponse(
                month = month.toString(),
                planned = planned,
                actual = actual,
                variance = actual.subtract(planned).money()
            )
        }

        val topMerchants = expenseTransactions
            .groupBy { merchantKey(it) }
            .map { (merchant, txns) -> merchant to txns.sumOf { it.amount }.money() }
            .sortedByDescending { it.second }
            .take(10)
            .map { (merchant, amount) ->
                TopMerchantResponse(
                    merchant = merchant,
                    amount = amount,
                    percentOfExpense = ratioPercent(amount, totalExpense)
                )
            }

        val monthlyExpenseTotals = months.map { month ->
            transactions.filter { it.type == TransactionType.EXPENSE && YearMonth.from(it.date) == month }
                .sumOf { it.amount }
                .money()
        }
        val monthlyBurnRate = if (monthlyExpenseTotals.isEmpty()) BigDecimal.ZERO.setScale(2)
        else monthlyExpenseTotals.reduce(BigDecimal::add)
            .divide(BigDecimal(monthlyExpenseTotals.size), 2, RoundingMode.HALF_UP)
        val currentBalance = accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
            .filter { !it.isArchived && (accountId == null || it.id == accountId) }
            .sumOf { it.currentBalance }
            .money()
        val runway = if (monthlyBurnRate > BigDecimal.ZERO) {
            currentBalance.divide(monthlyBurnRate, 2, RoundingMode.HALF_UP)
        } else {
            BigDecimal.ZERO.setScale(2)
        }

        val currentMonth = targetMonth
        val previousMonth = currentMonth.minusMonths(1)
        val previousYearMonth = currentMonth.minusYears(1)
        val currentMonthExpense = sumByMonthAndType(transactions, currentMonth, TransactionType.EXPENSE)
        val previousMonthExpense = sumByMonthAndType(transactions, previousMonth, TransactionType.EXPENSE)
        val previousYearExpense = sumByMonthAndType(transactions, previousYearMonth, TransactionType.EXPENSE)
        val expenseGrowth = ExpenseGrowthResponse(
            monthOverMonthPercent = ratioPercent(currentMonthExpense.subtract(previousMonthExpense).money(), previousMonthExpense),
            yearOverYearPercent = ratioPercent(currentMonthExpense.subtract(previousYearExpense).money(), previousYearExpense)
        )

        val monthlyIncomeTotals = months.map { month ->
            transactions.filter { it.type == TransactionType.INCOME && YearMonth.from(it.date) == month }
                .sumOf { it.amount }
                .money()
        }
        val avgIncome = if (monthlyIncomeTotals.isEmpty()) BigDecimal.ZERO.setScale(2)
        else monthlyIncomeTotals.reduce(BigDecimal::add)
            .divide(BigDecimal(monthlyIncomeTotals.size), 2, RoundingMode.HALF_UP)
        val incomeStdDev = stdDev(monthlyIncomeTotals)
        val stabilityScore = if (avgIncome > BigDecimal.ZERO) {
            BigDecimal(100).subtract(
                incomeStdDev.divide(avgIncome, 4, RoundingMode.HALF_UP)
                    .multiply(BigDecimal(100))
            ).coerceIn(BigDecimal.ZERO, BigDecimal(100)).setScale(2, RoundingMode.HALF_UP)
        } else {
            BigDecimal.ZERO.setScale(2)
        }

        val nonTransferTransactions = transactions.filter { it.type != TransactionType.TRANSFER }
        val nonTransferAmounts = nonTransferTransactions.map { it.amount }
        val largeThreshold = percentile(nonTransferAmounts, 0.90)
        val largeCandidates = nonTransferTransactions
            .filter { it.amount >= largeThreshold }
            .sortedByDescending { it.amount }
        val selectedLargeTransactions = if (largeCandidates.isNotEmpty()) {
            largeCandidates
        } else {
            nonTransferTransactions.sortedByDescending { it.amount }.take(10)
        }
        val largeTransactions = selectedLargeTransactions
            .take(20)
            .map {
                LargeTransactionResponse(
                    id = it.id.toString(),
                    date = it.date.toString(),
                    description = it.description,
                    accountName = it.account.name,
                    amount = it.amount.money(),
                    currency = it.currency,
                    type = it.type.name
                )
            }

        val categorySeasonality = transactions
            .filter { it.type == TransactionType.EXPENSE && it.category != null }
            .groupBy { it.category!! }
            .map { (category, categoryTxns) ->
                val monthTotals = months.map { month ->
                    val amount = categoryTxns
                        .filter { YearMonth.from(it.date) == month }
                        .sumOf { it.amount }
                        .money()
                    CategoryMonthAmountResponse(month = month.toString(), amount = amount)
                }
                CategorySeasonalityResponse(
                    categoryId = category.id.toString(),
                    categoryName = category.name,
                    monthly = monthTotals
                )
            }
            .sortedByDescending { row -> row.monthly.sumOf { it.amount } }
            .take(8)

        val refundKeywords = listOf("refund", "chargeback", "reversal", "dispute")
        val flaggedRefunds = expenseTransactions.count { txn ->
            val text = "${txn.description.orEmpty()} ${txn.notes.orEmpty()} ${txn.tags.joinToString(" ")} ${txn.category?.name.orEmpty()}".lowercase()
            refundKeywords.any { keyword -> text.contains(keyword) }
        }
        val refundRate = ratioPercent(BigDecimal(flaggedRefunds), BigDecimal(expenseTransactions.size))

        val deductibleKeywords = listOf(
            "tax", "vat", "software", "office", "equipment", "travel", "internet",
            "phone", "utilities", "rent", "insurance", "professional", "subscription"
        )
        val taxCategoryTotals = expenseTransactions
            .filter { txn ->
                val key = txn.category?.name?.lowercase().orEmpty()
                deductibleKeywords.any { key.contains(it) }
            }
            .groupBy { it.category?.name ?: "Uncategorized" }
            .map { (name, txns) -> TaxCategoryTotalResponse(name, txns.sumOf { it.amount }.money()) }
            .sortedByDescending { it.amount }

        val transferVolume = transferTransactions
            .groupBy { "${it.account.name} -> ${it.destinationAccount?.name ?: "Unknown"}" }
            .map { (pair, txns) ->
                val source = pair.substringBefore(" -> ")
                val destination = pair.substringAfter(" -> ")
                TransferVolumeResponse(
                    sourceAccount = source,
                    destinationAccount = destination,
                    amount = txns.sumOf { it.amount }.money()
                )
            }
            .sortedByDescending { it.amount }
            .take(12)

        val anomalyIds = detectAnomalies(transactions)
        val resolvedCount = transactions.count { it.id?.toString() in anomalyIds && it.notes.orEmpty().lowercase().contains("reviewed") }
        val unresolvedCount = anomalyIds.size - resolvedCount

        val startInstant = from.atStartOfDay().toInstant(java.time.ZoneOffset.UTC)
        val endInstant = to.plusDays(1).atStartOfDay().toInstant(java.time.ZoneOffset.UTC)
        val workspaceMembers = membershipRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
        val pendingInvites = invitationRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId)
            .count { it.status == InvitationStatus.PENDING }
        val createdTransactions = transactions.count { it.createdAt in startInstant..endInstant }
        val editedTransactions = transactions.count { it.updatedAt in startInstant..endInstant && it.updatedAt != it.createdAt }

        val recurringRulesInWindow = recurringRuleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId)
            .count { it.nextRunAt in from..to }
        val forecastMpe = forecastMape(monthlyExpenseTotals)
        val forecastAvailable = recurringRulesInWindow > 0 && forecastMpe != null

        val unpaid = unpaidInvoices(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
        val overdue = unpaid.filter { LocalDate.parse(it.dueDate).isBefore(LocalDate.now()) }
        val overdueTotal = overdue.sumOf { it.amount }.money()
        val agingBuckets = listOf(
            "0-30" to 0L..30L,
            "31-60" to 31L..60L,
            "61-90" to 61L..90L,
            "90+" to 91L..Long.MAX_VALUE
        ).map { (bucket, range) ->
            val amount = overdue
                .filter { invoice ->
                    val dueDate = LocalDate.parse(invoice.dueDate)
                    val overdueDays = java.time.temporal.ChronoUnit.DAYS.between(dueDate, LocalDate.now())
                    overdueDays in range
                }
                .sumOf { it.amount }
                .money()
            InvoiceAgingBucketResponse(bucket = bucket, amount = amount)
        }

        val accountsReceivable = accountsReceivableMetric(workspaceId, from, to, currency, member)

        return ReportInsightsResponse(
            overview = ReportOverviewResponse(
                totalIncome = totalIncome,
                totalExpense = totalExpense,
                net = net,
                savingsRatePercent = savingsRate,
                recurringExpensePercent = recurringPercent,
                attachmentCoveragePercent = attachmentCoveragePercent
            ),
            savingsRateSeries = savingsRateSeries,
            budgetVarianceSourceMonth = fallbackMonth?.toString(),
            budgetVariance = budgetVariance,
            budgetVarianceMonthly = budgetVarianceMonthly,
            topMerchants = topMerchants,
            recurringVsOneTime = RecurringVsOneTimeResponse(
                recurringExpense = recurringExpense,
                oneTimeExpense = oneTimeExpense.max(BigDecimal.ZERO).money(),
                recurringPercent = recurringPercent
            ),
            burnRate = BurnRateResponse(
                monthlyBurnRate = monthlyBurnRate,
                currentBalance = currentBalance,
                estimatedRunwayMonths = runway
            ),
            invoiceAging = InvoiceAgingResponse(
                available = unpaid.isNotEmpty(),
                overdueTotal = overdueTotal,
                buckets = agingBuckets
            ),
            accountsReceivable = accountsReceivable,
            expenseGrowth = expenseGrowth,
            incomeStability = IncomeStabilityResponse(
                averageMonthlyIncome = avgIncome,
                monthlyIncomeStdDev = incomeStdDev,
                stabilityScore = stabilityScore
            ),
            largeTransactionRange = LargeTransactionRangeResponse(
                minAmount = nonTransferAmounts.minOrNull()?.money() ?: BigDecimal.ZERO.setScale(2),
                maxAmount = nonTransferAmounts.maxOrNull()?.money() ?: BigDecimal.ZERO.setScale(2),
                thresholdAmount = largeThreshold.money(),
                consideredCount = nonTransferTransactions.size
            ),
            largeTransactions = largeTransactions,
            categorySeasonality = categorySeasonality,
            refundChargeback = RefundChargebackResponse(
                flaggedCount = flaggedRefunds,
                totalExpenseCount = expenseTransactions.size,
                ratePercent = refundRate
            ),
            taxSummary = TaxSummaryResponse(
                deductibleTotal = taxCategoryTotals.sumOf { it.amount }.money(),
                categories = taxCategoryTotals.take(10)
            ),
            transferVolume = transferVolume,
            attachmentCoverage = AttachmentCoverageResponse(
                attachedCount = attachmentCount,
                transactionCount = transactions.size,
                coveragePercent = attachmentCoveragePercent
            ),
            anomalies = AnomalySummaryResponse(
                flaggedCount = anomalyIds.size,
                resolvedCount = resolvedCount,
                unresolvedCount = unresolvedCount,
                flaggedTransactionIds = anomalyIds
            ),
            forecastAccuracy = ForecastAccuracyResponse(
                available = forecastAvailable,
                meanAbsolutePercentError = forecastMpe ?: BigDecimal.ZERO.setScale(2)
            ),
            workspaceActivity = WorkspaceActivityResponse(
                memberships = workspaceMembers.size,
                pendingInvitations = pendingInvites,
                createdTransactions = createdTransactions,
                editedTransactions = editedTransactions
            )
        )

        val savingsRateSeries = months.map { month ->
            val monthly = transactions.filter { YearMonth.from(it.date) == month }
            val income = monthly.filter { it.type == TransactionType.INCOME }.sumOf { it.amount }.money()
            val expenses = monthly.filter { it.type == TransactionType.EXPENSE }.sumOf { it.amount }.money()
            val monthlyNet = income.subtract(expenses).money()
            SavingsRatePointResponse(
                month = month.toString(),
                savingsRatePercent = ratioPercent(monthlyNet, income)
            )
        }

        val targetMonth = YearMonth.from(to)
        val allBudgets = budgetRepository.findByWorkspaceIdOrderByYearAscMonthAsc(workspaceId)
        val budgetsByMonth = allBudgets.groupBy { YearMonth.of(it.year, it.month) }
        val fallbackMonth = when {
            budgetsByMonth.containsKey(targetMonth) -> targetMonth
            else -> budgetsByMonth.keys
                .filter { !it.isAfter(targetMonth) }
                .maxOrNull()
                ?: budgetsByMonth.keys.maxOrNull()
        }

        val spentByCategoryByMonth = transactions
            .filter { it.type == TransactionType.EXPENSE && it.category != null }
            .groupBy { YearMonth.from(it.date) to it.category!! }
            .mapValues { (_, txns) -> txns.sumOf { it.amount }.money() }

        val budgetVariance = fallbackMonth?.let { sourceMonth ->
            budgetsByMonth[sourceMonth].orEmpty().map { budget ->
                val actual = spentByCategoryByMonth[sourceMonth to budget.category] ?: BigDecimal.ZERO.setScale(2)
                val planned = budget.plannedAmount.money()
                val variance = actual.subtract(planned).money()
                BudgetVarianceResponse(
                    categoryId = budget.category.id.toString(),
                    categoryName = budget.category.name,
                    planned = planned,
                    actual = actual,
                    variance = variance,
                    variancePercent = ratioPercent(variance, planned)
                )
            }
        } ?: emptyList()

        val budgetVarianceMonthly = months.map { month ->
            val monthBudgets = budgetsByMonth[month].orEmpty()
            val planned = monthBudgets.sumOf { it.plannedAmount }.money()
            val actual = spentByCategoryByMonth
                .filterKeys { (bucketMonth, _) -> bucketMonth == month }
                .values
                .fold(BigDecimal.ZERO.setScale(2), BigDecimal::add)
                .money()
            BudgetVarianceMonthlyResponse(
                month = month.toString(),
                planned = planned,
                actual = actual,
                variance = actual.subtract(planned).money()
            )
        }

        val topMerchants = expenseTransactions
            .groupBy { merchantKey(it) }
            .map { (merchant, txns) -> merchant to txns.sumOf { it.amount }.money() }
            .sortedByDescending { it.second }
            .take(10)
            .map { (merchant, amount) ->
                TopMerchantResponse(
                    merchant = merchant,
                    amount = amount,
                    percentOfExpense = ratioPercent(amount, totalExpense)
                )
            }

        val monthlyExpenseTotals = months.map { month ->
            transactions.filter { it.type == TransactionType.EXPENSE && YearMonth.from(it.date) == month }
                .sumOf { it.amount }
                .money()
        }
        val monthlyBurnRate = if (monthlyExpenseTotals.isEmpty()) BigDecimal.ZERO.setScale(2)
        else monthlyExpenseTotals.reduce(BigDecimal::add)
            .divide(BigDecimal(monthlyExpenseTotals.size), 2, RoundingMode.HALF_UP)
        val currentBalance = accountRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
            .filter { !it.isArchived && (accountId == null || it.id == accountId) }
            .sumOf { it.currentBalance }
            .money()
        val runway = if (monthlyBurnRate > BigDecimal.ZERO) {
            currentBalance.divide(monthlyBurnRate, 2, RoundingMode.HALF_UP)
        } else {
            BigDecimal.ZERO.setScale(2)
        }

        val currentMonth = targetMonth
        val previousMonth = currentMonth.minusMonths(1)
        val previousYearMonth = currentMonth.minusYears(1)
        val currentMonthExpense = sumByMonthAndType(transactions, currentMonth, TransactionType.EXPENSE)
        val previousMonthExpense = sumByMonthAndType(transactions, previousMonth, TransactionType.EXPENSE)
        val previousYearExpense = sumByMonthAndType(transactions, previousYearMonth, TransactionType.EXPENSE)
        val expenseGrowth = ExpenseGrowthResponse(
            monthOverMonthPercent = ratioPercent(currentMonthExpense.subtract(previousMonthExpense).money(), previousMonthExpense),
            yearOverYearPercent = ratioPercent(currentMonthExpense.subtract(previousYearExpense).money(), previousYearExpense)
        )

        val monthlyIncomeTotals = months.map { month ->
            transactions.filter { it.type == TransactionType.INCOME && YearMonth.from(it.date) == month }
                .sumOf { it.amount }
                .money()
        }
        val avgIncome = if (monthlyIncomeTotals.isEmpty()) BigDecimal.ZERO.setScale(2)
        else monthlyIncomeTotals.reduce(BigDecimal::add)
            .divide(BigDecimal(monthlyIncomeTotals.size), 2, RoundingMode.HALF_UP)
        val incomeStdDev = stdDev(monthlyIncomeTotals)
        val stabilityScore = if (avgIncome > BigDecimal.ZERO) {
            BigDecimal(100).subtract(
                incomeStdDev.divide(avgIncome, 4, RoundingMode.HALF_UP)
                    .multiply(BigDecimal(100))
            ).coerceIn(BigDecimal.ZERO, BigDecimal(100)).setScale(2, RoundingMode.HALF_UP)
        } else {
            BigDecimal.ZERO.setScale(2)
        }

        val nonTransferTransactions = transactions.filter { it.type != TransactionType.TRANSFER }
        val nonTransferAmounts = nonTransferTransactions.map { it.amount }
        val largeThreshold = percentile(nonTransferAmounts, 0.90)
        val largeCandidates = nonTransferTransactions
            .filter { it.amount >= largeThreshold }
            .sortedByDescending { it.amount }
        val selectedLargeTransactions = if (largeCandidates.isNotEmpty()) {
            largeCandidates
        } else {
            nonTransferTransactions.sortedByDescending { it.amount }.take(10)
        }
        val largeTransactions = selectedLargeTransactions
            .take(20)
            .map {
                LargeTransactionResponse(
                    id = it.id.toString(),
                    date = it.date.toString(),
                    description = it.description,
                    accountName = it.account.name,
                    amount = it.amount.money(),
                    currency = it.currency,
                    type = it.type.name
                )
            }

        val categorySeasonality = transactions
            .filter { it.type == TransactionType.EXPENSE && it.category != null }
            .groupBy { it.category!! }
            .map { (category, categoryTxns) ->
                val monthTotals = months.map { month ->
                    val amount = categoryTxns
                        .filter { YearMonth.from(it.date) == month }
                        .sumOf { it.amount }
                        .money()
                    CategoryMonthAmountResponse(month = month.toString(), amount = amount)
                }
                CategorySeasonalityResponse(
                    categoryId = category.id.toString(),
                    categoryName = category.name,
                    monthly = monthTotals
                )
            }
            .sortedByDescending { row -> row.monthly.sumOf { it.amount } }
            .take(8)

        val refundKeywords = listOf("refund", "chargeback", "reversal", "dispute")
        val flaggedRefunds = expenseTransactions.count { txn ->
            val text = "${txn.description.orEmpty()} ${txn.notes.orEmpty()} ${txn.tags.joinToString(" ")} ${txn.category?.name.orEmpty()}".lowercase()
            refundKeywords.any { keyword -> text.contains(keyword) }
        }
        val refundRate = ratioPercent(BigDecimal(flaggedRefunds), BigDecimal(expenseTransactions.size))

        val deductibleKeywords = listOf(
            "tax", "vat", "software", "office", "equipment", "travel", "internet",
            "phone", "utilities", "rent", "insurance", "professional", "subscription"
        )
        val taxCategoryTotals = expenseTransactions
            .filter { txn ->
                val key = txn.category?.name?.lowercase().orEmpty()
                deductibleKeywords.any { key.contains(it) }
            }
            .groupBy { it.category?.name ?: "Uncategorized" }
            .map { (name, txns) -> TaxCategoryTotalResponse(name, txns.sumOf { it.amount }.money()) }
            .sortedByDescending { it.amount }

        val transferVolume = transferTransactions
            .groupBy { "${it.account.name} -> ${it.destinationAccount?.name ?: "Unknown"}" }
            .map { (pair, txns) ->
                val source = pair.substringBefore(" -> ")
                val destination = pair.substringAfter(" -> ")
                TransferVolumeResponse(
                    sourceAccount = source,
                    destinationAccount = destination,
                    amount = txns.sumOf { it.amount }.money()
                )
            }
            .sortedByDescending { it.amount }
            .take(12)

        val anomalyIds = detectAnomalies(transactions)
        val resolvedCount = transactions.count { it.id?.toString() in anomalyIds && it.notes.orEmpty().lowercase().contains("reviewed") }
        val unresolvedCount = anomalyIds.size - resolvedCount

        val startInstant = from.atStartOfDay().toInstant(java.time.ZoneOffset.UTC)
        val endInstant = to.plusDays(1).atStartOfDay().toInstant(java.time.ZoneOffset.UTC)
        val workspaceMembers = membershipRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspaceId)
        val pendingInvites = invitationRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId)
            .count { it.status == InvitationStatus.PENDING }
        val createdTransactions = transactions.count { it.createdAt in startInstant..endInstant }
        val editedTransactions = transactions.count { it.updatedAt in startInstant..endInstant && it.updatedAt != it.createdAt }

        val recurringRulesInWindow = recurringRuleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId)
            .count { it.nextRunAt in from..to }
        val forecastMpe = forecastMape(monthlyExpenseTotals)
        val forecastAvailable = recurringRulesInWindow > 0 && forecastMpe != null

        val unpaid = unpaidInvoices(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
        val overdue = unpaid.filter { LocalDate.parse(it.dueDate).isBefore(LocalDate.now()) }
        val overdueTotal = overdue.sumOf { it.amount }.money()
        val agingBuckets = listOf(
            "0-30" to 0L..30L,
            "31-60" to 31L..60L,
            "61-90" to 61L..90L,
            "90+" to 91L..Long.MAX_VALUE
        ).map { (bucket, range) ->
            val amount = overdue
                .filter { invoice ->
                    val dueDate = LocalDate.parse(invoice.dueDate)
                    val overdueDays = java.time.temporal.ChronoUnit.DAYS.between(dueDate, LocalDate.now())
                    overdueDays in range
                }
                .sumOf { it.amount }
                .money()
            InvoiceAgingBucketResponse(bucket = bucket, amount = amount)
        }

        val accountsReceivable = accountsReceivableMetric(workspaceId, from, to, currency, member)

        return ReportInsightsResponse(
            overview = ReportOverviewResponse(
                totalIncome = totalIncome,
                totalExpense = totalExpense,
                net = net,
                savingsRatePercent = savingsRate,
                recurringExpensePercent = recurringPercent,
                attachmentCoveragePercent = attachmentCoveragePercent
            ),
            savingsRateSeries = savingsRateSeries,
            budgetVarianceSourceMonth = fallbackMonth?.toString(),
            budgetVariance = budgetVariance,
            budgetVarianceMonthly = budgetVarianceMonthly,
            topMerchants = topMerchants,
            recurringVsOneTime = RecurringVsOneTimeResponse(
                recurringExpense = recurringExpense,
                oneTimeExpense = oneTimeExpense.max(BigDecimal.ZERO).money(),
                recurringPercent = recurringPercent
            ),
            burnRate = BurnRateResponse(
                monthlyBurnRate = monthlyBurnRate,
                currentBalance = currentBalance,
                estimatedRunwayMonths = runway
            ),
            invoiceAging = InvoiceAgingResponse(
                available = unpaid.isNotEmpty(),
                overdueTotal = overdueTotal,
                buckets = agingBuckets
            ),
            accountsReceivable = accountsReceivable,
            expenseGrowth = expenseGrowth,
            incomeStability = IncomeStabilityResponse(
                averageMonthlyIncome = avgIncome,
                monthlyIncomeStdDev = incomeStdDev,
                stabilityScore = stabilityScore
            ),
            largeTransactionRange = LargeTransactionRangeResponse(
                minAmount = nonTransferAmounts.minOrNull()?.money() ?: BigDecimal.ZERO.setScale(2),
                maxAmount = nonTransferAmounts.maxOrNull()?.money() ?: BigDecimal.ZERO.setScale(2),
                thresholdAmount = largeThreshold.money(),
                consideredCount = nonTransferTransactions.size
            ),
            largeTransactions = largeTransactions,
            categorySeasonality = categorySeasonality,
            refundChargeback = RefundChargebackResponse(
                flaggedCount = flaggedRefunds,
                totalExpenseCount = expenseTransactions.size,
                ratePercent = refundRate
            ),
            taxSummary = TaxSummaryResponse(
                deductibleTotal = taxCategoryTotals.sumOf { it.amount }.money(),
                categories = taxCategoryTotals.take(10)
            ),
            transferVolume = transferVolume,
            attachmentCoverage = AttachmentCoverageResponse(
                attachedCount = attachmentCount,
                transactionCount = transactions.size,
                coveragePercent = attachmentCoveragePercent
            ),
            anomalies = AnomalySummaryResponse(
                flaggedCount = anomalyIds.size,
                resolvedCount = resolvedCount,
                unresolvedCount = unresolvedCount,
                flaggedTransactionIds = anomalyIds
            ),
            forecastAccuracy = ForecastAccuracyResponse(
                available = forecastAvailable,
                meanAbsolutePercentError = forecastMpe ?: BigDecimal.ZERO.setScale(2)
            ),
            workspaceActivity = WorkspaceActivityResponse(
                memberships = workspaceMembers.size,
                pendingInvitations = pendingInvites,
                createdTransactions = createdTransactions,
                editedTransactions = editedTransactions
            )
        )
    }

    fun exportCsv(
        jwt: Jwt,
        workspaceId: UUID,
        report: String,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): String =
        when (report) {
            "full" -> exportFullCsv(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
            "income-expense" -> buildCsv(
                listOf("month", "income", "expenses", "net"),
                incomeExpense(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.month, it.income, it.expenses, it.net) }
            )
            "spending-by-category" -> buildCsv(
                listOf("category", "amount", "percent"),
                spendingByCategory(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.categoryName, it.amount, it.percent) }
            )
            "cash-flow" -> buildCsv(
                listOf("date", "inflow", "outflow", "net"),
                cashFlow(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.date, it.inflow, it.outflow, it.net) }
            )
            "unpaid-invoices" -> buildCsv(
                listOf("invoice", "customer", "dueDate", "amount", "status"),
                unpaidInvoices(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                    .map { listOf(it.invoiceId, it.customerName, it.dueDate, it.amount, it.status) }
            )
            else -> throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported report export")
        }

    private fun exportFullCsv(
        jwt: Jwt,
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        accountId: UUID?,
        categoryId: UUID?,
        currency: String?,
        member: String?
    ): String {
        val blocks = mutableListOf<String>()

        blocks += "# income-expense"
        blocks += buildCsv(
            listOf("month", "income", "expenses", "net"),
            incomeExpense(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.month, it.income, it.expenses, it.net) }
        )

        blocks += ""
        blocks += "# spending-by-category"
        blocks += buildCsv(
            listOf("category", "amount", "percent"),
            spendingByCategory(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.categoryName, it.amount, it.percent) }
        )

        blocks += ""
        blocks += "# cash-flow"
        blocks += buildCsv(
            listOf("date", "inflow", "outflow", "net"),
            cashFlow(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.date, it.inflow, it.outflow, it.net) }
        )

        blocks += ""
        blocks += "# unpaid-invoices"
        blocks += buildCsv(
            listOf("invoice", "customer", "dueDate", "amount", "status"),
            unpaidInvoices(jwt, workspaceId, from, to, accountId, categoryId, currency, member)
                .map { listOf(it.invoiceId, it.customerName, it.dueDate, it.amount, it.status) }
        )

        return blocks.joinToString("\n")
    }

    private fun List<Transaction>.sumByType(type: TransactionType): BigDecimal =
        filter { it.type == type }.sumOf { it.amount }.money()

    private fun BigDecimal.money(): BigDecimal = setScale(2, RoundingMode.HALF_UP)

    private fun merchantKey(transaction: Transaction): String =
        transaction.description?.trim()?.takeIf { it.isNotBlank() }
            ?: transaction.category?.name
            ?: transaction.account.name

    private fun monthRange(from: LocalDate, to: LocalDate): List<YearMonth> {
        val start = YearMonth.from(from)
        val end = YearMonth.from(to)
        return generateSequence(start) { it.plusMonths(1) }
            .takeWhile { !it.isAfter(end) }
            .toList()
    }

    private fun ratioPercent(numerator: BigDecimal, denominator: BigDecimal): BigDecimal =
        if (denominator == BigDecimal.ZERO) {
            BigDecimal.ZERO.setScale(2)
        } else {
            numerator.divide(denominator, 6, RoundingMode.HALF_UP)
                .multiply(BigDecimal(100))
                .setScale(2, RoundingMode.HALF_UP)
        }

    private fun sumByMonthAndType(transactions: List<Transaction>, month: YearMonth, type: TransactionType): BigDecimal =
        transactions.filter { it.type == type && YearMonth.from(it.date) == month }
            .sumOf { it.amount }
            .money()

    private fun stdDev(values: List<BigDecimal>): BigDecimal {
        if (values.isEmpty()) return BigDecimal.ZERO.setScale(2)
        val avg = values.reduce(BigDecimal::add).divide(BigDecimal(values.size), 8, RoundingMode.HALF_UP)
        val variance = values
            .map { it.subtract(avg).toDouble().pow(2) }
            .average()
        return BigDecimal(sqrt(variance), MathContext.DECIMAL64).setScale(2, RoundingMode.HALF_UP)
    }

    private fun percentile(values: List<BigDecimal>, percentile: Double): BigDecimal {
        if (values.isEmpty()) return BigDecimal.ZERO.setScale(2)
        val sorted = values.sorted()
        val index = ((sorted.size - 1) * percentile).toInt().coerceIn(0, sorted.size - 1)
        return sorted[index].money()
    }

    private fun detectAnomalies(transactions: List<Transaction>): List<String> {
        val amounts = transactions.map { it.amount.toDouble() }
        if (amounts.size < 8) return emptyList()
        val avg = amounts.average()
        val variance = amounts.map { (it - avg).pow(2) }.average()
        val std = sqrt(variance)
        if (std == 0.0) return emptyList()
        return transactions
            .filter { txn ->
                val z = (txn.amount.toDouble() - avg) / std
                z >= 2.5
            }
            .mapNotNull { it.id?.toString() }
    }

    private fun invoiceSnapshots(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): List<InvoiceSnapshot> {
        val normalizedCurrency = currency?.trim()?.uppercase()?.takeIf { it.isNotBlank() }
        val normalizedMember = member?.trim()?.takeIf { it.isNotBlank() }
        return recurringRuleRepository.findByWorkspaceIdOrderByNextRunAtAsc(workspaceId)
            .asSequence()
            .filter { it.targetType == RecurringTargetType.INVOICE }
            .filter { !it.isPaused }
            .filter { normalizedMember == null || it.createdBy == normalizedMember }
            .mapNotNull { rule ->
                val template = runCatching { objectMapper.readValue(rule.templateData, InvoiceTemplate::class.java) }.getOrNull()
                    ?: return@mapNotNull null
                val amount = template.amount.toBigDecimalOrNull()?.setScale(2, RoundingMode.HALF_UP)
                    ?: BigDecimal.ZERO.setScale(2)
                val dueDate = rule.nextRunAt
                val status = if (dueDate.isBefore(LocalDate.now())) "OVERDUE" else "PENDING"
                InvoiceSnapshot(
                    id = rule.id?.toString() ?: return@mapNotNull null,
                    customerName = template.customerName.ifBlank { rule.name },
                    dueDate = dueDate,
                    amount = amount,
                    currency = template.currency.uppercase(),
                    status = status
                )
            }
            .filter { snapshot -> snapshot.dueDate in from..to || snapshot.status == "OVERDUE" }
            .filter { snapshot -> normalizedCurrency == null || snapshot.currency == normalizedCurrency }
            .toList()
    }

    private fun accountsReceivableMetric(
        workspaceId: UUID,
        from: LocalDate,
        to: LocalDate,
        currency: String?,
        member: String?
    ): AccountsReceivableResponse {
        val snapshots = invoiceSnapshots(workspaceId, from, to, currency, member)
        if (snapshots.isEmpty()) {
            return AccountsReceivableResponse(available = false, averageCollectionDays = BigDecimal.ZERO.setScale(2))
        }

        val incomeTransactions = transactionRepository.findReportTransactions(workspaceId)
            .filter { it.type == TransactionType.INCOME && !it.date.isBefore(from) && !it.date.isAfter(to) }

        val collectionDays = snapshots.mapNotNull { invoice ->
            val matchedIncomeDate = incomeTransactions
                .filter { txn -> txn.description.orEmpty().contains(invoice.customerName, ignoreCase = true) }
                .map { it.date }
                .filter { !it.isBefore(invoice.dueDate) }
                .minOrNull()
            if (matchedIncomeDate == null) {
                null
            } else {
                java.time.temporal.ChronoUnit.DAYS.between(invoice.dueDate, matchedIncomeDate).toBigDecimal()
            }
        }

        if (collectionDays.isEmpty()) {
            return AccountsReceivableResponse(available = false, averageCollectionDays = BigDecimal.ZERO.setScale(2))
        }

        val avg = collectionDays
            .reduce(BigDecimal::add)
            .divide(BigDecimal(collectionDays.size), 2, RoundingMode.HALF_UP)

        return AccountsReceivableResponse(
            available = true,
            averageCollectionDays = avg
        )
    }

    private fun forecastMape(monthlyActuals: List<BigDecimal>): BigDecimal? {
        if (monthlyActuals.size < 3) return null
        val pairs = monthlyActuals
            .zipWithNext { previous, current -> previous to current }
            .filter { (_, actual) -> actual > BigDecimal.ZERO }
        if (pairs.isEmpty()) return null
        val errors = pairs.map { (forecast, actual) ->
            actual.subtract(forecast).abs()
                .divide(actual, 6, RoundingMode.HALF_UP)
        }
        val mape = errors.reduce(BigDecimal::add)
            .divide(BigDecimal(errors.size), 6, RoundingMode.HALF_UP)
            .multiply(BigDecimal(100))
            .setScale(2, RoundingMode.HALF_UP)
        return mape
    }

    private data class InvoiceSnapshot(
        val id: String,
        val customerName: String,
        val dueDate: LocalDate,
        val amount: BigDecimal,
        val currency: String,
        val status: String
    )

    private fun buildCsv(headers: List<String>, rows: List<List<Any?>>): String =
        (listOf(headers) + rows)
            .joinToString("\n") { row ->
                row.joinToString(",") { value -> "\"${String.formatValue(value).replace("\"", "\"\"")}\"" }
            }

    private fun String.Companion.formatValue(value: Any?): String =
        when (value) {
            null -> ""
            is BigDecimal -> value.toPlainString()
            else -> value.toString()
        }

    companion object {
        val defaultFrom: LocalDate = LocalDate.now().minusMonths(5).withDayOfMonth(1)
        val defaultTo: LocalDate = LocalDate.now()
        val fileDateFormatter: DateTimeFormatter = DateTimeFormatter.BASIC_ISO_DATE
    }
}
