package studio.hodgepodge.snakeball

import android.app.Activity
import android.util.Log
import com.android.billingclient.api.*
import com.android.billingclient.api.BillingClient.BillingResponseCode as Code

/**
 * BillingManager — Google Play Billing Library wrapper.
 *
 * Snakeball only sells consumables (coins / gems), so every successful purchase is
 * consumed (which also acknowledges it) so the player can buy it again.
 */
class BillingManager(
    private val activity: Activity,
    // Result of an ACTIVE, user-initiated purchase (an in-flight web promise is
    // waiting on it). Do NOT consume here — the web verifies + grants server-side
    // and then calls finishTransaction() to consume.
    private val onPurchaseResult: (productId: String, requestId: String?, purchaseToken: String?, error: String?) -> Unit,
    // A purchase re-surfaced with NO in-flight promise: a prior purchase that was
    // never consumed (app killed before grant), or ITEM_ALREADY_OWNED. The web
    // verifies + grants + finishes it out of band. Prevents "paid, got nothing".
    private val onDeferredPurchase: (purchaseToken: String, productId: String) -> Unit
) : PurchasesUpdatedListener {

    companion object {
        private const val TAG = "BillingManager"
        // SKUs must match the web layer's STORE and the Play Console product ids.
        val PRODUCT_IDS = listOf(
            "coins.5000", "coins.30000",
            "gems.small", "gems.big"
        )
    }

    private val billingClient: BillingClient = BillingClient.newBuilder(activity)
        .setListener(this)
        // Billing v8 removed the no-arg enablePendingPurchases(). One-time products
        // only — Snakeball sells consumables, so do NOT add enablePrepaidPlans().
        .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
        )
        .build()

    // Main thread only. Keep the exact attempt alive through the sheet even if
    // the JS promise times out. Never rebind a late result to a newer JS id.
    private class Attempt(val productId: String, val requestId: String?) {
        var launchedAt: Long? = null
    }
    private var active: Attempt? = null
    private val seenTokens = mutableSetOf<String>()
    private val waiting = mutableListOf<(Boolean) -> Unit>()
    private var destroyed = false

    // Startup, onResume and JS-ready recovery can all arrive during setup.
    private fun connect(callback: (Boolean) -> Unit) {
        if (destroyed) return
        if (billingClient.isReady) return callback(true)
        waiting.add(callback)
        if (waiting.size > 1) return
        try {
            billingClient.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(result: BillingResult) {
                    activity.runOnUiThread { connected(result.responseCode == Code.OK) }
                }

                override fun onBillingServiceDisconnected() {
                    activity.runOnUiThread {
                        connected(false)
                        // A sheet may still send its result after disconnection.
                        active?.takeIf { it.launchedAt == null }?.let { complete(it, "failed") }
                    }
                }
            })
        } catch (_: RuntimeException) {
            connected(false)
        }
    }

    private fun connected(ready: Boolean) {
        val callbacks = waiting.toList()
        waiting.clear()
        callbacks.forEach { it(ready) }
    }

    private fun complete(attempt: Attempt, error: String?, token: String? = null) {
        if (active !== attempt) return
        active = null
        onPurchaseResult(attempt.productId, attempt.requestId, token, error)
    }

    fun purchase(productId: String, requestId: String?) {
        if (active != null || productId !in PRODUCT_IDS || destroyed) {
            onPurchaseResult(productId, requestId, null, if (active != null) "busy" else "failed")
            return
        }
        val attempt = Attempt(productId, requestId)
        active = attempt
        // Abandon a stuck preflight before a late callback can open a sheet.
        activity.window.decorView.postDelayed({
            if (attempt.launchedAt == null) complete(attempt, "failed")
        }, 30_000)
        queryOwned { owned ->
            if (active !== attempt) return@queryOwned
            owned?.forEach { seenTokens.add(it.purchaseToken) }
            val existing = owned?.firstOrNull { productId in it.products }
            when {
                owned == null -> complete(attempt, "failed")
                existing == null -> loadAndLaunch(attempt)
                existing.purchaseState == Purchase.PurchaseState.PURCHASED -> {
                    complete(attempt, "owned")
                    deferPurchase(existing)
                }
                existing.purchaseState == Purchase.PurchaseState.PENDING -> complete(attempt, "pending")
                else -> complete(attempt, "failed")
            }
        }
    }

    private fun loadAndLaunch(attempt: Attempt) {
        val product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(attempt.productId)
            .setProductType(BillingClient.ProductType.INAPP)
            .build()
        val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build()
        try {
            billingClient.queryProductDetailsAsync(params) { result, query ->
                activity.runOnUiThread {
                    if (active !== attempt) return@runOnUiThread
                    val details = query.productDetailsList.firstOrNull { it.productId == attempt.productId }
                    if (result.responseCode != Code.OK || details == null || activity.isFinishing || activity.isDestroyed) {
                        complete(attempt, "failed")
                        return@runOnUiThread
                    }
                    try {
                        val item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details).build()
                        val flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(item)).build()
                        attempt.launchedAt = System.currentTimeMillis()
                        val launch = billingClient.launchBillingFlow(activity, flow)
                        if (launch.responseCode != Code.OK) failFlow(attempt, launch.responseCode)
                    } catch (_: RuntimeException) {
                        complete(attempt, if (attempt.launchedAt == null) "failed" else "unknown")
                    }
                }
            }
        } catch (_: RuntimeException) {
            complete(attempt, "failed")
        }
    }

    private fun failFlow(attempt: Attempt, code: Int, afterLaunch: Boolean = false) {
        when (code) {
            Code.USER_CANCELED -> complete(attempt, "cancelled")
            Code.ITEM_ALREADY_OWNED -> {
                complete(attempt, "owned")
                redeliverUnconsumedPurchases()
            }
            else -> complete(attempt, if (afterLaunch) "unknown" else "failed")
        }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        activity.runOnUiThread {
            if (destroyed) return@runOnUiThread
            val attempt = active?.takeIf { it.launchedAt != null }
            if (result.responseCode != Code.OK) {
                if (attempt != null) failFlow(attempt, result.responseCode, afterLaunch = true)
                else if (result.responseCode == Code.ITEM_ALREADY_OWNED) redeliverUnconsumedPurchases()
                return@runOnUiThread
            }
            if (purchases.isNullOrEmpty()) {
                if (attempt != null) complete(attempt, "unknown")
                return@runOnUiThread
            }
            // Play also sends pending approvals and other purchases to this
            // listener. Never use the latest JS id for an ambiguous receipt.
            for (purchase in purchases) {
                val token = purchase.purchaseToken
                val fresh = seenTokens.add(token)
                if (attempt == null || !fresh || purchase.products.singleOrNull() != attempt.productId) {
                    deferPurchase(purchase)
                    continue
                }
                if (purchases.size != 1 || purchase.purchaseTime < (attempt.launchedAt ?: Long.MAX_VALUE)) {
                    // Clock skew or a batch prevents positive attribution.
                    // Close this attempt without crediting a specific JS request.
                    // Verification still uses only the deferred store token.
                    complete(attempt, "unknown")
                    deferPurchase(purchase)
                    continue
                }
                when (purchase.purchaseState) {
                    Purchase.PurchaseState.PURCHASED ->
                        if (token.isNotBlank()) complete(attempt, null, token) else complete(attempt, "unknown")
                    Purchase.PurchaseState.PENDING -> complete(attempt, "pending")
                    else -> complete(attempt, "unknown")
                }
            }
        }
    }

    private fun queryOwned(callback: (List<Purchase>?) -> Unit) {
        connect { ready ->
            if (!ready) return@connect callback(null)
            val params = QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
            try {
                billingClient.queryPurchasesAsync(params) { result, purchases ->
                    activity.runOnUiThread {
                        if (!destroyed) callback(purchases.takeIf { result.responseCode == Code.OK })
                    }
                }
            } catch (_: RuntimeException) {
                callback(null)
            }
        }
    }

    private fun deferPurchase(purchase: Purchase) {
        val id = purchase.products.singleOrNull() ?: return
        if (id in PRODUCT_IDS && purchase.purchaseState == Purchase.PurchaseState.PURCHASED &&
            purchase.purchaseToken.isNotBlank()) {
            onDeferredPurchase(purchase.purchaseToken, id)
        }
    }

    fun redeliverUnconsumedPurchases(onResume: Boolean = false) {
        // Capture the sheet before querying. Never settle a different request
        // that started while Play was fetching the inventory.
        val sheet = active?.takeIf { onResume && it.launchedAt != null }
        queryOwned { owned ->
            if (owned == null) return@queryOwned
            if (sheet != null && active === sheet) {
                val item = owned.singleOrNull { sheet.productId in it.products }
                if (item != null && item.products.singleOrNull() == sheet.productId &&
                    item.purchaseToken.isNotBlank() &&
                    item.purchaseTime >= (sheet.launchedAt ?: Long.MAX_VALUE) &&
                    seenTokens.add(item.purchaseToken)) {
                    // Inventory proves ownership, not a JS request id. Keep
                    // the receipt out of band even when releasing the sheet.
                    when (item.purchaseState) {
                        Purchase.PurchaseState.PURCHASED -> complete(sheet, "owned")
                        Purchase.PurchaseState.PENDING -> complete(sheet, "pending")
                    }
                }
            }
            owned.forEach(::deferPurchase)
        }
    }

    // ─── Consume (consumables → consume also acknowledges) ─

    fun finishTransaction(purchaseToken: String, productId: String) {
        connect { ready ->
            if (!ready) return@connect
            val params = ConsumeParams.newBuilder()
                .setPurchaseToken(purchaseToken)
                .build()
            billingClient.consumeAsync(params) { result, _ ->
                Log.d(TAG, "Consume result for $productId: ${result.responseCode}")
            }
        }
    }

    fun destroy() {
        destroyed = true
        waiting.clear()
        active = null
        billingClient.endConnection()
    }
}
