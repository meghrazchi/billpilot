package com.billpilot.transactions

import java.util.UUID

/**
 * Lets a module that builds on transactions protect the ones it depends on, without this module
 * having to know about it.
 */
interface TransactionGuard {
    /** Throws when the amount of one of these transactions must not change on its own. */
    fun requireChangeable(transactionIds: Collection<UUID>)
}
