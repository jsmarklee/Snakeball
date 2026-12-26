package studio.hodgepodge.snakeball

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.google.ads.mediation.admob.AdMobAdapter
import android.view.View
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import org.json.JSONObject

// Game background color — keep in sync with the web game (#0a0a1a) so there's no
// white flash before the WebView paints its first frame.
private const val GAME_BG = "#0a0a1a"

// Must stay false while index.html ADS_ENABLED is false. The dependency remains linked
// for a later rollout, but launch builds must not initialize or preload the AdMob SDK.
private const val NATIVE_ADS_ENABLED = false

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private var rootContainer: FrameLayout? = null
    private var offlineOverlay: View? = null
    private var rewardedAd: RewardedAd? = null
    private var pendingRewardEarned: Boolean = false
    private var rewardCallbackFired: Boolean = false
    lateinit var billingManager: BillingManager
    // Play Games 가 콘솔에 설정되지 않았으면 아예 생성하지 않는다(아래 onCreate 참조).
    // lateinit 이면 미설정 빌드에서 브리지가 건드리는 순간 UninitializedPropertyAccessException
    // 으로 죽으므로 nullable 로 둔다.
    var playGamesManager: PlayGamesManager? = null
    private final var TAG = "MainActivity"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (NATIVE_ADS_ENABLED) {
            // Defense-in-depth against AdMob "invalid activity" suspensions: register our own
            // devices as test devices so they ALWAYS get test ads — even on release/internal-test
            // builds where BuildConfig.DEBUG is false and the real ad unit would otherwise serve.
            val testDeviceIds = listOf<String>(
                // "PASTE_HASH_FROM_LOGCAT_HERE",
            )
            MobileAds.setRequestConfiguration(
                RequestConfiguration.Builder()
                    .setTestDeviceIds(testDeviceIds)
                    .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG)
                    .build()
            )
            MobileAds.initialize(this) {}
            loadRewardedAd()
        }

        // Initialize Billing Manager for IAP. All Snakeball products are consumables.
        // On a successful purchase we surface the token to the web layer and do NOT
        // consume yet — the web verifies + grants server-side, then calls
        // finishTransaction() to consume. Consuming before the grant would take the
        // money and lose the reward if the grant failed (cold-start/network/kill).
        billingManager = BillingManager(
            this,
            onPurchaseResult = { success, purchaseToken, productId, _ ->
                val json = if (success) {
                    JSONObject().apply {
                        put("success", true)
                        put("purchaseToken", purchaseToken ?: "")
                        put("productId", productId ?: "")
                    }.toString()
                } else {
                    "{ \"success\": false }"
                }
                if (::webView.isInitialized) {
                    webView.post {
                        webView.evaluateJavascript("window.__bridgeCallbacks('iapPurchase', $json);", null)
                    }
                }
            },
            onDeferredPurchase = { purchaseToken, productId ->
                // Re-surfaced purchase with no in-flight promise (unconsumed at
                // launch / ITEM_ALREADY_OWNED) → verify + grant + consume out of band.
                if (::webView.isInitialized) {
                    val json = JSONObject().apply {
                        put("success", true)
                        put("purchaseToken", purchaseToken)
                        put("productId", productId)
                    }.toString()
                    webView.post {
                        webView.evaluateJavascript("window.__bridgeCallbacks('iapDeferredTransaction', $json);", null)
                    }
                }
            }
        )
        billingManager.startConnection { billingManager.redeliverUnconsumedPurchases() }

        // Play Games Services: 초기화 + 런치 시 사인인 (iOS Game Center와 동일 역할).
        //
        // ⚠️ games_app_id 가 플레이스홀더면 아예 시도하지 않는다. 미설정 상태에서 인증을
        // 걸면 절대 성공하지 못하는데, PlayGamesManager 는 무음 실패를 대화형 signIn() 으로
        // 승격시키므로 **매 콜드스타트마다 게임 시작 전에 Play Games 오류 시트가 뜰 수 있다.**
        // 그리고 인증이 안 되면 리더보드 버튼도 눌러도 무반응이 된다(죽은 버튼 = 심사 리스크).
        // 콘솔에서 실제 id 를 넣으면(LAUNCH.md §F) 이 가드가 저절로 풀리고, 웹 레이어에도
        // __nativeLeaderboardAvailable 로 알려 버튼이 다시 나타난다.
        val pgsAppId = getString(R.string.games_app_id)
        val pgsConfigured = pgsAppId.isNotBlank() && !pgsAppId.all { it == '0' }
        if (pgsConfigured) {
            val pgs = PlayGamesManager(this)
            playGamesManager = pgs
            pgs.initialize()
            pgs.authenticate { success ->
                android.util.Log.d(TAG, "Play Games sign-in on launch: $success")
                // 이 블록은 webView 생성보다 먼저 실행되고 콜백은 비동기라, 콜백 시점에
                // webView 가 아직 없을 수 있다. 위 billing 콜백들과 같은 가드를 쓴다.
                if (success && ::webView.isInitialized) {
                    webView.post {
                        webView.evaluateJavascript("window.__nativeLeaderboardAvailable = true;", null)
                    }
                }
            }
        } else {
            android.util.Log.w(TAG, "Play Games not configured (games_app_id placeholder) — skipping sign-in")
        }

        // Keep screen awake during gameplay
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        // Edge-to-edge: draw behind system bars
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        // Hide the status bar completely
        androidx.core.view.WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(androidx.core.view.WindowInsetsCompat.Type.statusBars())
        }

        // Only enable WebView debugging in debug builds
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        // Create WebView directly (no Compose wrapper)
        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor(GAME_BG))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)

            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = true
            settings.databaseEnabled = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            // LOAD_DEFAULT, not LOAD_NO_CACHE. NO_CACHE applied to every subresource, so
            // each cold start re-downloaded ~390 KB gzipped — including the three.js and
            // Firebase CDN bundles that ship `max-age=31536000, immutable`. Instant game
            // updates are unaffected: Firebase Hosting serves the entry document as
            // `no-cache, max-age=0, must-revalidate` (verified by curl), so index.html is
            // always revalidated. Do NOT use LOAD_CACHE_ELSE_NETWORK — that would serve a
            // stale build.
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.mediaPlaybackRequiresUserGesture = false
            // Disable pinch/zoom — this is a full-screen game, not a document.
            settings.setSupportZoom(false)
            settings.builtInZoomControls = false
            settings.displayZoomControls = false

            // Disable long-press text selection / context menu (game canvas).
            isLongClickable = false
            setOnLongClickListener { true }

            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    android.util.Log.i("SB_WebView", "🌐 Loading started: $url")
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    android.util.Log.i("SB_WebView", "✅ Loading finished: $url")
                    hideOfflineOverlay()
                }

                override fun onReceivedError(view: WebView?, request: android.webkit.WebResourceRequest?, error: android.webkit.WebResourceError?) {
                    super.onReceivedError(view, request, error)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        android.util.Log.e("SB_WebView", "❌ Resource Error [${request?.url}]: ${error?.description}")
                        // Only the MAIN frame means "the game didn't load" — a failed
                        // subresource must not cover a working game. Ports the iOS
                        // behaviour (WebView.swift); without it a network drop left
                        // Chrome's raw ERR_INTERNET_DISCONNECTED page inside a branded
                        // game with no way out but force-quit.
                        if (request?.isForMainFrame == true) showOfflineOverlay()
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: android.webkit.RenderProcessGoneDetail?
                ): Boolean {
                    // The renderer was killed (usually OOM in the background). Without
                    // handling this the whole Activity is torn down by the system.
                    android.util.Log.e("SB_WebView", "❌ Render process gone — reloading")
                    view?.let {
                        (it.parent as? android.view.ViewGroup)?.removeView(it)
                        it.destroy()
                    }
                    recreate()
                    return true
                }

                override fun onReceivedHttpError(view: WebView?, request: android.webkit.WebResourceRequest?, errorResponse: android.webkit.WebResourceResponse?) {
                    super.onReceivedHttpError(view, request, errorResponse)
                    android.util.Log.e("SB_WebView", "❌ HTTP Error [${request?.url}]: ${errorResponse?.statusCode}")
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    consoleMessage?.let {
                        android.util.Log.d("SB_Console", "${it.messageLevel()}: ${it.message()} [${it.sourceId()}:${it.lineNumber()}]")
                    }
                    return true
                }
            }

            addJavascriptInterface(AndroidBridge(this, this@MainActivity, this@MainActivity), "AndroidBridge")
            loadUrl("https://snakeball-game.web.app")
        }

        // Set as content view directly
        val container = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor(GAME_BG))
            addView(webView, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            ))
        }
        rootContainer = container
        SafeGameFrame.attach(container)
        setContentView(container)

        // Hardware back: navigate WebView history if possible, otherwise send the task
        // to the background instead of killing the activity (avoids losing game state).
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
                } else {
                    moveTaskToBack(true)
                }
            }
        })
    }

    // Real ads run ONLY on a genuine Play Store production install. Debug, adb/sideload,
    // or a directly-installed release APK all serve Google's TEST unit, so a self-tap
    // during QA can never trigger an AdMob "invalid activity" suspension. Mirrors
    // MinefieldSweeper/pow2 hardening — critical given Snakeball's prior strike.
    // ⚠️ Play Store internal-test track STILL reports "com.android.vending" → real ads.
    // Register that device via testDeviceIds in onCreate before tapping real ads there.
    private fun useRealAds(): Boolean {
        if (BuildConfig.DEBUG) return false
        return try {
            val installer = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                packageManager.getInstallSourceInfo(packageName).installingPackageName
            } else {
                @Suppress("DEPRECATION")
                packageManager.getInstallerPackageName(packageName)
            }
            installer == "com.android.vending"
        } catch (e: Exception) {
            false // fail-safe: unknown installer → test ads (never risk the account)
        }
    }

    private fun loadRewardedAd() {
        if (!NATIVE_ADS_ENABLED) return

        // Force non-personalized ads. The ad-free manifest strips AD_ID/AdServices
        // permissions too; keep this request-level defense for a future ad-enabled build
        // so changing a manifest permission cannot silently contradict the privacy policy.
        // (EEA consent via UMP/CMP is a separate, console-side task — see LAUNCH-AUDIT.)
        val npaExtras = Bundle().apply { putString("npa", "1") }
        val adRequest = AdRequest.Builder()
            .addNetworkExtrasBundle(AdMobAdapter::class.java, npaExtras)
            .build()
        val testAdUnitId = "ca-app-pub-3940256099942544/5224354917" // Google test rewarded (Android)
        val realAdUnitId = "ca-app-pub-1020671244071695/2878083384" // snakeball-android-rewarded
        val adUnitId = if (useRealAds()) realAdUnitId else testAdUnitId

        RewardedAd.load(this, adUnitId,
            adRequest, object : RewardedAdLoadCallback() {
                override fun onAdFailedToLoad(adError: LoadAdError) {
                    android.util.Log.d(TAG, "Failed to load: ${adError.message}")
                    rewardedAd = null

                    if (BuildConfig.DEBUG) {
                        showAdErrorAlert("Ad Load Failed: ${adError.message}")
                    }
                }

                override fun onAdLoaded(ad: RewardedAd) {
                    android.util.Log.d(TAG, "Ad was loaded.")
                    rewardedAd = ad
                }
            })
    }

    private fun showAdErrorAlert(message: String) {
        runOnUiThread {
            android.app.AlertDialog.Builder(this@MainActivity)
                .setTitle("AdMob Debug Error")
                .setMessage(message)
                .setPositiveButton("OK", null)
                .show()
        }
    }

    fun showRewardedAd() {
        if (!NATIVE_ADS_ENABLED) {
            android.util.Log.d(TAG, "Rewarded ads are disabled for this release.")
            signalRewardFailure()
            return
        }
        if (rewardedAd != null) {
            pendingRewardEarned = false
            rewardCallbackFired = false

            rewardedAd?.fullScreenContentCallback = object: FullScreenContentCallback() {
                override fun onAdClicked() {
                    android.util.Log.d(TAG, "Ad was clicked.")
                }
                override fun onAdDismissedFullScreenContent() {
                    android.util.Log.d(TAG, "Ad dismissed fullscreen content.")
                    rewardedAd = null
                    loadRewardedAd() // Preload next ad

                    val rewarded = pendingRewardEarned
                    if (!rewardCallbackFired) {
                        rewardCallbackFired = true
                        val js = if (rewarded) {
                            "window.__bridgeCallbacks('adReward', { success: true, type: 'reward', amount: 1 });"
                        } else {
                            "window.__bridgeCallbacks('adReward', { success: false });"
                        }
                        webView.post { webView.evaluateJavascript(js, null) }
                    }
                }
                override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                    android.util.Log.e(TAG, "Ad failed to show fullscreen content: ${adError.message}")
                    rewardedAd = null

                    if (BuildConfig.DEBUG) {
                        showAdErrorAlert("Ad Show Failed: ${adError.message}")
                    }

                    if (!rewardCallbackFired) {
                        rewardCallbackFired = true
                        signalRewardFailure()
                    }
                }
                override fun onAdImpression() {
                    android.util.Log.d(TAG, "Ad recorded an impression.")
                }
                override fun onAdShowedFullScreenContent() {
                    android.util.Log.d(TAG, "Ad showed fullscreen content.")
                }
            }

            rewardedAd?.show(this) { _ ->
                // Reward earned — but don't signal JS yet. We wait until the ad is
                // fully dismissed (onAdDismissedFullScreenContent) to fire the callback.
                android.util.Log.d(TAG, "User earned the reward.")
                pendingRewardEarned = true
            }
        } else {
            android.util.Log.d(TAG, "The rewarded ad wasn't ready yet.")

            if (BuildConfig.DEBUG) {
                showAdErrorAlert("The rewarded ad wasn't ready yet.")
            }

            signalRewardFailure()
        }
    }

    private fun signalRewardFailure() {
        if (!::webView.isInitialized) return
        val js = "window.__bridgeCallbacks('adReward', { success: false });"
        webView.post { webView.evaluateJavascript(js, null) }
    }

    override fun onPause() {
        super.onPause()
        // Pause WebView JS timers + media (matches iOS app backgrounding behavior)
        if (::webView.isInitialized) {
            webView.onPause()
            webView.pauseTimers()
        }
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) {
            webView.onResume()
            webView.resumeTimers()
        }
        // Recover any purchase that completed/was approved while backgrounded and
        // hasn't been consumed yet (server-idempotent, so re-delivery is safe).
        if (::billingManager.isInitialized) {
            billingManager.redeliverUnconsumedPurchases()
        }
    }

    /**
     * Full-screen "can't connect" overlay with a Retry button, shown when the MAIN frame
     * fails to load. Mirrors the iOS implementation in WebView.swift so both wrappers
     * behave the same. Built in code rather than a layout XML to keep the wrapper a
     * single file, and styled with GAME_BG so it reads as part of the game.
     */
    private fun showOfflineOverlay() {
        if (offlineOverlay != null) return
        val root = rootContainer ?: return
        val pad = (16 * resources.displayMetrics.density).toInt()

        val title = android.widget.TextView(this).apply {
            text = getString(R.string.offline_title)
            setTextColor(Color.WHITE)
            textSize = 20f
            gravity = android.view.Gravity.CENTER
        }
        val body = android.widget.TextView(this).apply {
            text = getString(R.string.offline_message)
            setTextColor(Color.parseColor("#8a8aa8"))
            textSize = 14f
            gravity = android.view.Gravity.CENTER
            setPadding(pad, pad / 2, pad, pad)
        }
        val retry = android.widget.Button(this).apply {
            text = getString(R.string.offline_retry)
            setOnClickListener {
                hideOfflineOverlay()
                webView.reload()
            }
        }
        val column = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            gravity = android.view.Gravity.CENTER
            setPadding(pad * 2, pad * 2, pad * 2, pad * 2)
            addView(title); addView(body); addView(retry)
        }
        val overlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(GAME_BG))
            isClickable = true          // swallow taps so the dead WebView can't be touched
            addView(column, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                android.view.Gravity.CENTER
            ))
        }
        root.addView(overlay, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        offlineOverlay = overlay
    }

    private fun hideOfflineOverlay() {
        offlineOverlay?.let { (it.parent as? android.view.ViewGroup)?.removeView(it) }
        offlineOverlay = null
    }

    override fun onDestroy() {
        billingManager.destroy()
        hideOfflineOverlay()
        rootContainer = null
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("AndroidBridge")
            (webView.parent as? android.view.ViewGroup)?.removeView(webView)
            webView.destroy()
        }
        super.onDestroy()
    }
}

class AndroidBridge(private val webView: WebView, private val context: Context, private val activity: MainActivity) {

    @JavascriptInterface
    fun vibrate(json: String) {
        try {
            val obj = JSONObject(json)
            val type = obj.optString("type", "medium")

            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vibratorManager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vibratorManager.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            }

            val duration = when (type) {
                "light" -> 10L
                "medium" -> 30L
                "heavy" -> 60L
                "success" -> 40L
                "error" -> 50L
                else -> 30L
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(duration)
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @JavascriptInterface
    fun showRewardedAd(json: String? = null) {
        // json may carry { customData } but Snakeball's rewarded flow is uniform,
        // so we just show the ad and report success/failure.
        activity.runOnUiThread {
            activity.showRewardedAd()
        }
    }

    // ─── IAP (consumables only) ───────────────────────────

    @JavascriptInterface
    fun purchase(json: String? = null) {
        try {
            val obj = JSONObject(json ?: "{}")
            val productId = obj.optString("productId", "")
            if (productId.isNotEmpty()) {
                activity.runOnUiThread {
                    activity.billingManager.purchase(productId)
                }
            } else {
                val js = "window.__bridgeCallbacks('iapPurchase', { success: false });"
                webView.post { webView.evaluateJavascript(js, null) }
            }
        } catch (e: Exception) {
            val js = "window.__bridgeCallbacks('iapPurchase', { success: false });"
            webView.post { webView.evaluateJavascript(js, null) }
        }
    }

    @JavascriptInterface
    fun finishTransaction(json: String? = null) {
        // Web confirms the server granted the reward → consume the purchase so it
        // can be bought again (and stops being re-delivered). Deferred until now so
        // a failed grant leaves the purchase unconsumed for retry.
        try {
            val obj = JSONObject(json ?: "{}")
            val purchaseToken = obj.optString("purchaseToken", "")
            val productId = obj.optString("productId", "")
            if (purchaseToken.isNotEmpty()) {
                activity.runOnUiThread {
                    activity.billingManager.finishTransaction(purchaseToken, productId)
                }
            }
        } catch (e: Exception) {
            android.util.Log.e("AndroidBridge", "finishTransaction error: ${e.message}")
        }
    }

    // ─── Device ID ──────────────────────────────────────

    @JavascriptInterface
    fun getRecoveryCredential(json: String? = null) {
        val credential = try { RecoveryCredentialStore(context).getOrCreate() } catch (_: Exception) { null }
        val payload = JSONObject()
        if (credential != null) {
            payload.put("credential", credential)
            payload.put("kind", "android_backup_v2")
            payload.put("credentialVersion", 2)
        } else {
            payload.put("error", "RECOVERY_CREDENTIAL_UNAVAILABLE")
        }
        val js = "window.__bridgeCallbacks('recoveryCredential', $payload);"
        webView.post { webView.evaluateJavascript(js, null) }
    }

    @JavascriptInterface
    fun getDeviceId(json: String? = null) {
        // Older cached web builds may still ask for this; never expose ANDROID_ID.
        val js = "window.__bridgeCallbacks('deviceId', { id: '' });"
        webView.post { webView.evaluateJavascript(js, null) }
    }

    // ─── Cross-promo install detection ────────────────────
    // 형제 게임이 설치돼 있는지 PackageManager로 질의하고, callId로 키된 JS 콜백
    // 레지스트리로 결과를 회신한다(여러 게임 동시 질의가 안 섞이게). Android 11+ 에선
    // 질의하는 각 package가 AndroidManifest <queries>에 선언돼 있어야 보인다(아니면 항상
    // false). callId는 JS에서 "installCheck:<n>"로 생성 — evaluateJavascript() 문자열을
    // 인젝션-안전하게 유지하려 영숫자 + ':'만 echo한다.
    @JavascriptInterface
    fun isInstalled(packageName: String, callId: String) {
        if (callId.isBlank() || !callId.all { it.isLetterOrDigit() || it == ':' }) return
        val installed = try {
            context.packageManager.getPackageInfo(packageName, 0)
            true
        } catch (e: Exception) {
            false
        }
        webView.post {
            webView.evaluateJavascript(
                "window.__bridgeCallbacks('$callId', { installed: $installed });", null
            )
        }
    }

    // ─── Play Games Services (leaderboards) ───────────────

    @JavascriptInterface
    fun submitScore(json: String? = null) {
        try {
            val obj = JSONObject(json ?: "{}")
            val score = obj.optLong("score", 0L)
            activity.runOnUiThread {
                activity.playGamesManager?.submitScore(score) { success ->
                    val js = "window.__bridgeCallbacks('gameCenterScore', { success: $success });"
                    webView.post { webView.evaluateJavascript(js, null) }
                }
            }
        } catch (e: Exception) {
            android.util.Log.e("AndroidBridge", "submitScore error: ${e.message}")
        }
    }

    @JavascriptInterface
    fun showLeaderboard(json: String? = null) {
        activity.runOnUiThread {
            activity.playGamesManager?.showLeaderboard()
        }
    }

    // ─── In-app links & email (About section) ─────────────
    // Privacy/Terms via ACTION_VIEW (browser), Support via ACTION_SENDTO (mail app).
    // Wrapped + fail-soft so a missing handler app never crashes the game.

    @JavascriptInterface
    fun openUrl(json: String? = null) {
        try {
            val url = JSONObject(json ?: "{}").optString("url", "")
            if (url.isEmpty()) return
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.runOnUiThread {
                try { context.startActivity(intent) } catch (e: Exception) { e.printStackTrace() }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @JavascriptInterface
    fun composeEmail(json: String? = null) {
        try {
            val to = JSONObject(json ?: "{}").optString("to", "")
            if (to.isEmpty()) return
            val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:$to")).apply {
                putExtra(Intent.EXTRA_SUBJECT, "Snakeball Support")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.runOnUiThread {
                try { context.startActivity(intent) } catch (e: Exception) { e.printStackTrace() }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
