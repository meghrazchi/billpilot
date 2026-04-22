package com.billpilot.accounts

import com.fasterxml.jackson.annotation.JsonCreator
import com.fasterxml.jackson.annotation.JsonProperty
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.NotNull
import java.math.BigDecimal
import java.time.Instant
import java.util.UUID

data class CreateAccountRequest @JsonCreator constructor(
    @JsonProperty("name") @field:NotBlank val name: String = "",
    @JsonProperty("type") @field:NotNull val type: AccountType = AccountType.BANK_ACCOUNT,
    @JsonProperty("currency") @field:NotBlank val currency: String = "USD",
    @JsonProperty("openingBalance") val openingBalance: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("creditLimit") val creditLimit: BigDecimal? = null
)

data class UpdateAccountRequest @JsonCreator constructor(
    @JsonProperty("name") @field:NotBlank val name: String = "",
    @JsonProperty("type") @field:NotNull val type: AccountType = AccountType.BANK_ACCOUNT,
    @JsonProperty("currency") @field:NotBlank val currency: String = "USD",
    @JsonProperty("creditLimit") val creditLimit: BigDecimal? = null,
    @JsonProperty("isArchived") val isArchived: Boolean = false
)

data class TransferRequest @JsonCreator constructor(
    @JsonProperty("sourceAccountId") @field:NotNull val sourceAccountId: UUID? = null,
    @JsonProperty("destinationAccountId") @field:NotNull val destinationAccountId: UUID? = null,
    @JsonProperty("amount") @field:DecimalMin("0.01") val amount: BigDecimal = BigDecimal.ZERO,
    @JsonProperty("description") val description: String? = null
)

data class AccountResponse(
    val id: UUID,
    val tenantId: UUID,
    val name: String,
    val type: AccountType,
    val currency: String,
    val openingBalance: BigDecimal,
    val currentBalance: BigDecimal,
    val creditLimit: BigDecimal?,
    val isArchived: Boolean,
    val createdAt: Instant,
    val updatedAt: Instant
)

data class AccountEntryResponse(
    val id: UUID,
    val accountId: UUID,
    val type: AccountEntryType,
    val amount: BigDecimal,
    val balanceAfter: BigDecimal,
    val description: String?,
    val transferGroupId: UUID?,
    val transactionId: UUID?,
    val createdAt: Instant
)

data class TransferResponse(
    val source: AccountResponse,
    val destination: AccountResponse,
    val entries: List<AccountEntryResponse>
)
