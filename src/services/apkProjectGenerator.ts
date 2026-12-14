import JSZip from 'jszip';
import type { ApkBuildConfig } from '../types';

export interface GeneratedApkFile {
  path: string;
  label: string;
  language: 'xml' | 'kotlin' | 'gradle' | 'yaml' | 'markdown' | 'html';
  content: string;
}

export function buildAndroidFiles(config: ApkBuildConfig): GeneratedApkFile[] {
  const pkg = config.packageName.trim() || 'com.setmail.app';
  const pkgPath = pkg.replace(/\./g, '/');
  const appName = config.appName.trim() || 'SET MAIL';

  const androidManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="${appName}"
        android:supportsRtl="true"
        android:theme="@style/Theme.SetMail"
        android:usesCleartextTraffic="false"
        tools:targetApi="${config.targetSdk}">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:launchMode="singleTop">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".FloatingOverlayService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Floating SET MAIL circle over all apps for 1-tap temp email, inbox preview, and OTP auto-copy" />
        </service>
    </application>
</manifest>
`;

  const mainActivity = `package ${pkg}

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var promptedOnLaunch = false

    private val overlayPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        if (Settings.canDrawOverlays(this)) {
            startFloatingSetMailOverlay()
            syncOverlayStateToWeb(true)
            Toast.makeText(this, "SET Floating Overlay Active!", Toast.LENGTH_SHORT).show()
        } else {
            Toast.makeText(
                this,
                "Please allow 'Display over other apps' so the SET circle can float over all apps.",
                Toast.LENGTH_LONG
            ).show()
            syncOverlayStateToWeb(false)
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {
        if (Settings.canDrawOverlays(this)) {
            startFloatingSetMailOverlay()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            webViewClient = WebViewClient()
            webChromeClient = WebChromeClient()
            addJavascriptInterface(AndroidOverlayBridge(), "AndroidOverlayBridge")
            loadUrl("file:///android_asset/index.html")
        }

        setContentView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        // Prompt user immediately on first launch if overlay permission is not granted yet
        if (${config.enableFloatingOverlay} && !Settings.canDrawOverlays(this) && !promptedOnLaunch) {
            promptedOnLaunch = true
            showOverlayPermissionDialog()
        }
    }

    override fun onResume() {
        super.onResume()
        val granted = Settings.canDrawOverlays(this)
        if (granted && ${config.enableFloatingOverlay}) {
            startFloatingSetMailOverlay()
        }
        syncOverlayStateToWeb(granted)
    }

    private fun showOverlayPermissionDialog() {
        AlertDialog.Builder(this)
            .setTitle("Enable SET Floating Overlay")
            .setMessage("অন্য সব অ্যাপের ওপর গোল SET বাটনটি ভাসিয়ে রাখতে 'Allow display over other apps' পারমিশন দিন। এতে যেকোনো অ্যাপ থেকেই মেইল ও OTP কোড নিতে পারবেন।")
            .setPositiveButton("Allow Overlay") { _, _ ->
                requestOverlayPermissionAndStart()
            }
            .setNegativeButton("Later", null)
            .show()
    }

    private fun syncOverlayStateToWeb(granted: Boolean) {
        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript(
                    "window.onNativeOverlayPermission && window.onNativeOverlayPermission($granted);",
                    null
                )
            }
        }
    }

    fun requestOverlayPermissionAndStart() {
        if (!Settings.canDrawOverlays(this)) {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            )
            overlayPermissionLauncher.launch(intent)
        } else {
            startFloatingSetMailOverlay()
            syncOverlayStateToWeb(true)
            Toast.makeText(this, "SET Floating Circle is running over all apps!", Toast.LENGTH_SHORT).show()
        }
    }

    private fun startFloatingSetMailOverlay() {
        val serviceIntent = Intent(this, FloatingOverlayService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(serviceIntent)
        } else {
            startService(serviceIntent)
        }
    }

    inner class AndroidOverlayBridge {
        @JavascriptInterface
        fun requestOverlayPermission() {
            runOnUiThread { requestOverlayPermissionAndStart() }
        }

        @JavascriptInterface
        fun hasOverlayPermission(): Boolean {
            return Settings.canDrawOverlays(this@MainActivity)
        }

        @JavascriptInterface
        fun syncActiveAccount(email: String, token: String) {
            OverlaySessionStore.updateAccount(email, token)
        }

        @JavascriptInterface
        fun copyText(label: String, value: String) {
            runOnUiThread {
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                clipboard.setPrimaryClip(ClipData.newPlainText(label, value))
            }
        }
    }
}
`;

  const floatingOverlayService = `package ${pkg}

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.abs

class FloatingOverlayService : Service() {

    private lateinit var windowManager: WindowManager
    private lateinit var setCircleBtn: TextView
    private lateinit var circleParams: WindowManager.LayoutParams

    private var miniPanelView: LinearLayout? = null
    private var panelEmailText: TextView? = null
    private var panelMessagesContainer: LinearLayout? = null
    private var otpBannerView: TextView? = null
    private val hideOtpBannerRunnable = Runnable { hideOtpBanner() }

    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val mainHandler = Handler(Looper.getMainLooper())
    private val seenIds = mutableSetOf<String>()

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundNotification()
        return START_STICKY
    }

    override fun onCreate() {
        super.onCreate()
        startForegroundNotification()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager

        val density = resources.displayMetrics.density
        val sizePx = (62 * density).toInt()

        // Round "SET" Floating Circle visible over all Android apps
        setCircleBtn = TextView(this).apply {
            text = "SET"
            textSize = 15f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#F5B041"))
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#0B0B0D"))
                setStroke((3f * density).toInt(), Color.parseColor("#F5B041"))
            }
            elevation = 20f
        }

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        circleParams = WindowManager.LayoutParams(
            sizePx,
            sizePx,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 24
            y = 320
        }

        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false
        var longPressTriggered = false

        val longPressRunnable = Runnable {
            if (!moved) {
                longPressTriggered = true
                toggleMiniInboxPanel()
            }
        }

        setCircleBtn.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = circleParams.x
                    initialY = circleParams.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    longPressTriggered = false
                    mainHandler.postDelayed(longPressRunnable, 480)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - touchX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (abs(dx) > 10 || abs(dy) > 10) {
                        moved = true
                        mainHandler.removeCallbacks(longPressRunnable)
                    }
                    circleParams.x = initialX + dx
                    circleParams.y = initialY + dy
                    windowManager.updateViewLayout(setCircleBtn, circleParams)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    mainHandler.removeCallbacks(longPressRunnable)
                    if (!moved && !longPressTriggered) {
                        // Single Tap: Generate fresh temp mail & copy immediately, OR toggle panel if already has active mail?
                        // 1-Tap always generates fresh mail & auto-copies; Long-press opens floating Inbox panel over other apps!
                        generateFreshMailAndAutoCopy()
                    }
                    true
                }
                MotionEvent.ACTION_CANCEL -> {
                    mainHandler.removeCallbacks(longPressRunnable)
                    false
                }
                else -> false
            }
        }

        windowManager.addView(setCircleBtn, circleParams)

        // Ensure an active mail exists immediately
        if (OverlaySessionStore.currentEmail.isEmpty()) {
            generateFreshMailAndAutoCopy()
        }

        // Background Inbox & OTP Poller (runs while you use Facebook, Chrome, TikTok, etc.)
        if (${config.enableAutoOtpCopy}) {
            scope.launch {
                while (isActive) {
                    delay(2500)
                    val token = OverlaySessionStore.currentToken
                    if (token.isEmpty()) continue
                    try {
                        val messages = MailTmApi.fetchMessages(token)
                        var updated = false
                        for (msg in messages) {
                            if (seenIds.add(msg.id)) {
                                updated = true
                                val fullBody = MailTmApi.fetchBody(token, msg.id)
                                val fullText = "\${msg.subject} \$fullBody"
                                val otp = MailTmApi.extractOtpCode(fullText)
                                OverlaySessionStore.addMessage(
                                    OverlayMailItem(
                                        id = msg.id,
                                        from = msg.from,
                                        subject = msg.subject,
                                        body = fullBody.ifEmpty { msg.intro },
                                        otp = otp
                                    )
                                )
                                if (otp.isNotEmpty()) {
                                    autoCopyToClipboard("SET_MAIL_OTP", otp, "OTP $otp Auto-Copied!")
                                    mainHandler.post { showOtpBanner(otp) }
                                } else {
                                    mainHandler.post {
                                        Toast.makeText(
                                            this@FloatingOverlayService,
                                            "New Mail: \${msg.subject}",
                                            Toast.LENGTH_SHORT
                                        ).show()
                                    }
                                }
                            }
                        }
                        if (updated) {
                            mainHandler.post { refreshMiniPanelUI() }
                        }
                    } catch (_: Exception) {
                        // Retry on next cycle
                    }
                }
            }
        }
    }

    private fun toggleMiniInboxPanel() {
        if (miniPanelView != null) {
            closeMiniInboxPanel()
            return
        }

        val density = resources.displayMetrics.density
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((14 * density).toInt(), (14 * density).toInt(), (14 * density).toInt(), (14 * density).toInt())
            background = GradientDrawable().apply {
                cornerRadius = 18 * density
                setColor(Color.parseColor("#121216"))
                setStroke((1.5f * density).toInt(), Color.parseColor("#F5B041"))
            }
            elevation = 24f
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val titleView = TextView(this).apply {
            text = "SET MAIL · Floating Inbox"
            textSize = 14f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#F5B041"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val closeBtn = Button(this).apply {
            text = "Minimize"
            textSize = 11f
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#27272F"))
            setOnClickListener { closeMiniInboxPanel() }
        }
        headerRow.addView(titleView)
        headerRow.addView(closeBtn)
        panel.addView(headerRow)

        val emailDisplay = TextView(this).apply {
            text = OverlaySessionStore.currentEmail.ifEmpty { "Tap New Mail to generate..." }
            textSize = 12f
            setTypeface(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.WHITE)
            setPadding((10 * density).toInt(), (10 * density).toInt(), (10 * density).toInt(), (10 * density).toInt())
            background = GradientDrawable().apply {
                cornerRadius = 10 * density
                setColor(Color.parseColor("#0B0B0D"))
            }
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.topMargin = (10 * density).toInt()
            layoutParams = lp
            setOnClickListener {
                val addr = OverlaySessionStore.currentEmail
                if (addr.isNotEmpty()) {
                    autoCopyToClipboard("SET_MAIL", addr, "Copied: $addr")
                }
            }
        }
        panelEmailText = emailDisplay
        panel.addView(emailDisplay)

        val actionRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.topMargin = (8 * density).toInt()
            layoutParams = lp
        }
        val newBtn = Button(this).apply {
            text = "New SET Mail"
            textSize = 12f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#0B0B0D"))
            setBackgroundColor(Color.parseColor("#F5B041"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { generateFreshMailAndAutoCopy() }
        }
        val copyBtn = Button(this).apply {
            text = "Copy Mail"
            textSize = 12f
            setTextColor(Color.parseColor("#F5B041"))
            setBackgroundColor(Color.parseColor("#202026"))
            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            lp.marginStart = (8 * density).toInt()
            layoutParams = lp
            setOnClickListener {
                val addr = OverlaySessionStore.currentEmail
                if (addr.isNotEmpty()) autoCopyToClipboard("SET_MAIL", addr, "Copied: $addr")
            }
        }
        actionRow.addView(newBtn)
        actionRow.addView(copyBtn)
        panel.addView(actionRow)

        val scroll = ScrollView(this).apply {
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (190 * density).toInt()
            )
            lp.topMargin = (10 * density).toInt()
            layoutParams = lp
        }
        val msgContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        panelMessagesContainer = msgContainer
        scroll.addView(msgContainer)
        panel.addView(scroll)

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val panelWidth = (resources.displayMetrics.widthPixels * 0.88f).toInt()
        val panelParams = WindowManager.LayoutParams(
            panelWidth,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = 140
        }

        miniPanelView = panel
        windowManager.addView(panel, panelParams)
        refreshMiniPanelUI()
    }

    private fun refreshMiniPanelUI() {
        panelEmailText?.text = OverlaySessionStore.currentEmail.ifEmpty { "Generating..." }
        val container = panelMessagesContainer ?: return
        container.removeAllViews()

        val density = resources.displayMetrics.density
        val items = OverlaySessionStore.getMessages()
        if (items.isEmpty()) {
            val emptyTv = TextView(this).apply {
                text = "Waiting for emails & OTP codes... (Long-press SET anytime to open/close)"
                textSize = 11f
                setTextColor(Color.parseColor("#A1A1AA"))
                setPadding(4, 12, 4, 4)
            }
            container.addView(emptyTv)
            return
        }

        for (item in items) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding((10 * density).toInt(), (8 * density).toInt(), (10 * density).toInt(), (8 * density).toInt())
                background = GradientDrawable().apply {
                    cornerRadius = 10 * density
                    setColor(Color.parseColor("#18181E"))
                }
                val lp = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
                lp.bottomMargin = (6 * density).toInt()
                layoutParams = lp
                setOnClickListener {
                    val toCopy = item.otp.ifEmpty { item.body }
                    autoCopyToClipboard("SET_MAIL_ITEM", toCopy, "Copied: $toCopy")
                }
            }
            val subj = TextView(this).apply {
                text = item.subject
                textSize = 12f
                setTypeface(null, Typeface.BOLD)
                setTextColor(Color.WHITE)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            }
            val sub = TextView(this).apply {
                text = if (item.otp.isNotEmpty()) "OTP: \${item.otp} (Tap to copy)" else item.body
                textSize = 11f
                setTextColor(
                    if (item.otp.isNotEmpty()) Color.parseColor("#34D399") else Color.parseColor("#A1A1AA")
                )
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            }
            row.addView(subj)
            row.addView(sub)
            container.addView(row)
        }
    }

    private fun closeMiniInboxPanel() {
        miniPanelView?.let {
            windowManager.removeView(it)
            miniPanelView = null
            panelEmailText = null
            panelMessagesContainer = null
        }
    }

    private fun startForegroundNotification() {
        val channelId = "set_mail_overlay_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "${appName} Overlay",
                NotificationManager.IMPORTANCE_LOW
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }

        val launchIntent = Intent(this, MainActivity::class.java)
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("${appName} Floating SET Active")
            .setContentText("Tap SET circle for fresh mail · Long-press SET for floating inbox")
            .setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(1001, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(1001, notification)
        }
    }

    private fun generateFreshMailAndAutoCopy() {
        scope.launch {
            try {
                seenIds.clear()
                val freshAccount = MailTmApi.createUniqueAccount()
                OverlaySessionStore.updateAccount(freshAccount.address, freshAccount.token)
                autoCopyToClipboard("SET_MAIL", freshAccount.address, "Copied: \${freshAccount.address}")
                mainHandler.post { refreshMiniPanelUI() }
            } catch (_: Exception) {
                mainHandler.post {
                    Toast.makeText(
                        this@FloatingOverlayService,
                        "Network error creating mail",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        }
    }

    private fun showOtpBanner(otp: String) {
        hideOtpBanner()
        val density = resources.displayMetrics.density
        val banner = TextView(this).apply {
            text = "OTP: $otp  ·  Auto-Copied"
            textSize = 12f
            setTypeface(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor("#34D399"))
            setPadding((14 * density).toInt(), (9 * density).toInt(), (14 * density).toInt(), (9 * density).toInt())
            background = GradientDrawable().apply {
                cornerRadius = 999f
                setColor(Color.parseColor("#0B0B0D"))
                setStroke((2f * density).toInt(), Color.parseColor("#34D399"))
            }
            elevation = 24f
            setOnClickListener {
                autoCopyToClipboard("SET_MAIL_OTP", otp, "OTP $otp Copied!")
                hideOtpBanner()
            }
        }

        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val bannerParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = 110
        }

        otpBannerView = banner
        windowManager.addView(banner, bannerParams)
        mainHandler.postDelayed(hideOtpBannerRunnable, 8000)
    }

    private fun hideOtpBanner() {
        mainHandler.removeCallbacks(hideOtpBannerRunnable)
        otpBannerView?.let {
            try {
                windowManager.removeView(it)
            } catch (_: Exception) {
            }
            otpBannerView = null
        }
    }

    private fun autoCopyToClipboard(label: String, value: String, toastMsg: String) {
        mainHandler.post {
            val writeClip = {
                val clipboard = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
                clipboard.setPrimaryClip(ClipData.newPlainText(label, value))
            }

            // On Android 10+ (API 29+), briefly grant overlay window focus so background clipboard writes succeed
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && ::setCircleBtn.isInitialized && ::circleParams.isInitialized) {
                try {
                    circleParams.flags = WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                    windowManager.updateViewLayout(setCircleBtn, circleParams)
                    setCircleBtn.isFocusableInTouchMode = true
                    setCircleBtn.requestFocus()
                    writeClip()
                    mainHandler.postDelayed({
                        try {
                            writeClip()
                            setCircleBtn.isFocusableInTouchMode = false
                            circleParams.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            windowManager.updateViewLayout(setCircleBtn, circleParams)
                        } catch (_: Exception) {
                        }
                    }, 140)
                } catch (_: Exception) {
                    writeClip()
                }
            } else {
                writeClip()
            }

            if (::setCircleBtn.isInitialized) {
                setCircleBtn.text = "SET"
                setCircleBtn.animate().scaleX(1.14f).scaleY(1.14f).setDuration(120).withEndAction {
                    setCircleBtn.animate().scaleX(1f).scaleY(1f).setDuration(120).start()
                }.start()
            }
            Toast.makeText(this, toastMsg, Toast.LENGTH_SHORT).show()
        }
    }

    override fun onDestroy() {
        hideOtpBanner()
        closeMiniInboxPanel()
        if (::setCircleBtn.isInitialized) {
            windowManager.removeView(setCircleBtn)
        }
        scope.cancel()
        if (Settings.canDrawOverlays(this)) {
            val restartIntent = Intent(applicationContext, FloatingOverlayService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                applicationContext.startForegroundService(restartIntent)
            } else {
                applicationContext.startService(restartIntent)
            }
        }
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`;

  const mailTmApi = `package ${pkg}

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.TimeUnit

data class MailAccount(
    val address: String,
    val token: String
)

data class MailSummary(
    val id: String,
    val from: String,
    val subject: String,
    val intro: String
)

data class OverlayMailItem(
    val id: String,
    val from: String,
    val subject: String,
    val body: String,
    val otp: String
)

object OverlaySessionStore {
    @Volatile
    var currentEmail: String = ""
        private set

    @Volatile
    var currentToken: String = ""
        private set

    private val items = CopyOnWriteArrayList<OverlayMailItem>()

    fun updateAccount(email: String, token: String) {
        currentEmail = email
        currentToken = token
        items.clear()
    }

    fun addMessage(item: OverlayMailItem) {
        items.add(0, item)
    }

    fun getMessages(): List<OverlayMailItem> = items.toList()
}

object MailTmApi {
    private const val BASE_URL = "https://api.mail.tm"
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    fun createUniqueAccount(): MailAccount {
        val domainReq = Request.Builder().url("$BASE_URL/domains").get().build()
        val domainJson = client.newCall(domainReq).execute().use { res ->
            JSONObject(res.body?.string() ?: "{}")
        }
        val members = domainJson.optJSONArray("hydra:member")
        val domain = if (members != null && members.length() > 0) {
            members.getJSONObject(0).getString("domain")
        } else {
            "mail.tm"
        }

        val rand = (100000..999999).random()
        val stamp = System.currentTimeMillis().toString(36).takeLast(4)
        val address = "set.\$stamp\$rand@\$domain"
        val password = "SetMail#\${(100000..999999).random()}"

        val accPayload = JSONObject()
            .put("address", address)
            .put("password", password)
            .toString()

        val accReq = Request.Builder()
            .url("$BASE_URL/accounts")
            .post(accPayload.toRequestBody(jsonMediaType))
            .build()
        client.newCall(accReq).execute().close()

        val tokenReq = Request.Builder()
            .url("$BASE_URL/token")
            .post(accPayload.toRequestBody(jsonMediaType))
            .build()
        val tokenJson = client.newCall(tokenReq).execute().use { res ->
            JSONObject(res.body?.string() ?: "{}")
        }
        val token = tokenJson.optString("token", "")
        return MailAccount(address = address, token = token)
    }

    fun fetchMessages(token: String): List<MailSummary> {
        val req = Request.Builder()
            .url("$BASE_URL/messages")
            .addHeader("Authorization", "Bearer $token")
            .get()
            .build()
        val root = client.newCall(req).execute().use { res ->
            JSONObject(res.body?.string() ?: "{}")
        }
        val members = root.optJSONArray("hydra:member") ?: return emptyList()
        val list = mutableListOf<MailSummary>()
        for (i in 0 until members.length()) {
            val item = members.getJSONObject(i)
            val fromObj = item.optJSONObject("from")
            list.add(
                MailSummary(
                    id = item.optString("id"),
                    from = fromObj?.optString("address", "Sender") ?: "Sender",
                    subject = item.optString("subject", ""),
                    intro = item.optString("intro", "")
                )
            )
        }
        return list
    }

    fun fetchBody(token: String, messageId: String): String {
        val req = Request.Builder()
            .url("$BASE_URL/messages/$messageId")
            .addHeader("Authorization", "Bearer $token")
            .get()
            .build()
        val json = client.newCall(req).execute().use { res ->
            JSONObject(res.body?.string() ?: "{}")
        }
        val plain = json.optString("text", "").trim()
        if (plain.isNotEmpty()) return plain

        val htmlArr = json.optJSONArray("html") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until htmlArr.length()) {
            sb.append(htmlArr.optString(i, "")).append(' ')
        }
        return stripHtml(sb.toString())
    }

    private fun stripHtml(html: String): String {
        return html
            .replace(Regex("<style[\\\\s\\\\S]*?</style>", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("<script[\\\\s\\\\S]*?</script>", RegexOption.IGNORE_CASE), " ")
            .replace(Regex("<[^>]+>"), " ")
            .replace("&nbsp;", " ")
            .replace(Regex("\\\\s+"), " ")
            .trim()
    }

    fun extractOtpCode(rawText: String): String {
        val clean = stripHtml(rawText)
        if (clean.isEmpty()) return ""

        val keywordRegex = Regex(
            "(?:code|otp|pin|passcode|verify|verification|confirm|security)[^\\\\d]{0,24}(\\\\d{3}[-\\\\s]?\\\\d{3}|\\\\d{4,8})",
            RegexOption.IGNORE_CASE
        )
        keywordRegex.find(clean)?.groupValues?.getOrNull(1)?.let { match ->
            return match.replace(Regex("[-\\\\s]"), "")
        }

        Regex("\\\\b(\\\\d{3}-\\\\d{3})\\\\b").find(clean)?.groupValues?.getOrNull(1)?.let { match ->
            return match.replace("-", "")
        }

        val allDigits = Regex("\\\\b(\\\\d{4,8})\\\\b").findAll(clean).map { it.groupValues[1] }.toList()
        if (allDigits.isEmpty()) return ""
        return allDigits.firstOrNull { !Regex("^20[2-3]\\\\d$").matches(it) } ?: allDigits.first()
    }
}
`;

  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${pkg}"
    compileSdk = ${config.targetSdk}

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = ${config.minSdk}
        targetSdk = ${config.targetSdk}
        versionCode = ${config.versionCode}
        versionName = "${config.versionName}"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}
`;

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "SET MAIL"
include(":app")
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  const themesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.SetMail" parent="Theme.Material3.Dark.NoActionBar">
        <item name="android:statusBarColor">#0B0B0D</item>
        <item name="android:navigationBarColor">#0B0B0D</item>
        <item name="android:windowBackground">#0B0B0D</item>
    </style>
</resources>
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${appName}</string>
</resources>
`;

  const launcherIconBg = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0B0B0D"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`;

  const launcherIconFg = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:pathData="M54,20a34,34 0 1,0 0,68a34,34 0 1,0 0,-68z"
        android:strokeWidth="4"
        android:strokeColor="#F5B041"
        android:fillColor="#16161A" />
    <path
        android:pathData="M34,42h40v24h-40z"
        android:strokeWidth="3.5"
        android:strokeColor="#F5B041"
        android:fillColor="#0B0B0D" />
    <path
        android:pathData="M36,44l18,13l18,-13"
        android:strokeWidth="3.5"
        android:strokeLineCap="round"
        android:strokeLineJoin="round"
        android:strokeColor="#FAD7A0" />
</vector>
`;

  const adaptiveIconXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;

  const githubWorkflow = `name: Build SET MAIL APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17

      - name: Setup Android SDK
        uses: android-actions/setup-android@v3

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.9

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon

      - name: Upload SET MAIL APK
        uses: actions/upload-artifact@v4
        with:
          name: SET-MAIL-debug-apk
          path: app/build/outputs/apk/debug/app-debug.apk
`;

  const readmeMd = `# ${appName} — Android APK Build Guide

This complete Android project wraps **${appName}** into a native Android app with a real **SYSTEM_ALERT_WINDOW** floating \`SET\` circle that stays on top of every app on your phone.

## How the Floating SET Circle Works on Your Phone
- **Single Tap SET**: Instantly creates a fresh temporary email and copies it to your phone clipboard.
- **Long-Press SET**: Opens a floating **Mini Inbox** right over Facebook, TikTok, Chrome, or any app so you can view received emails and tap to copy OTP codes without switching apps.
- **Auto OTP Copy**: Polls incoming emails in the background and automatically copies verification codes to clipboard.

## Option 1: Build APK Without a PC (GitHub Actions - Recommended on Mobile)
1. Extract this ZIP and upload all files to a new GitHub repository.
2. Open the **Actions** tab in your GitHub repository.
3. Click **Build SET MAIL APK** -> **Run workflow**.
4. After ~2 minutes, download **SET-MAIL-debug-apk** (contains \`app-debug.apk\`) and install it on your Android phone!

## Option 2: Build in Android Studio
1. Open this extracted folder in **Android Studio**.
2. Wait for Gradle Sync to finish.
3. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
4. Install \`app/build/outputs/apk/debug/app-debug.apk\` on your device.
`;

  const webViewAssetHtml = buildAndroidWebViewAssetHtml(appName);

  return [
    {
      path: 'app/src/main/AndroidManifest.xml',
      label: 'AndroidManifest.xml',
      language: 'xml',
      content: androidManifest,
    },
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      label: 'MainActivity.kt',
      language: 'kotlin',
      content: mainActivity,
    },
    {
      path: `app/src/main/java/${pkgPath}/FloatingOverlayService.kt`,
      label: 'FloatingOverlayService.kt',
      language: 'kotlin',
      content: floatingOverlayService,
    },
    {
      path: `app/src/main/java/${pkgPath}/MailTmApi.kt`,
      label: 'MailTmApi.kt',
      language: 'kotlin',
      content: mailTmApi,
    },
    {
      path: 'app/build.gradle.kts',
      label: 'app/build.gradle.kts',
      language: 'gradle',
      content: appBuildGradle,
    },
    {
      path: 'build.gradle.kts',
      label: 'build.gradle.kts',
      language: 'gradle',
      content: rootBuildGradle,
    },
    {
      path: 'settings.gradle.kts',
      label: 'settings.gradle.kts',
      language: 'gradle',
      content: settingsGradle,
    },
    {
      path: 'gradle.properties',
      label: 'gradle.properties',
      language: 'gradle',
      content: gradleProperties,
    },
    {
      path: '.github/workflows/build-apk.yml',
      label: 'GitHub Actions APK Builder',
      language: 'yaml',
      content: githubWorkflow,
    },
    {
      path: 'app/src/main/assets/index.html',
      label: 'assets/index.html (WebView UI)',
      language: 'html',
      content: webViewAssetHtml,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      label: 'res/values/themes.xml',
      language: 'xml',
      content: themesXml,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      label: 'res/values/strings.xml',
      language: 'xml',
      content: stringsXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_background.xml',
      label: 'res/drawable/ic_launcher_background.xml',
      language: 'xml',
      content: launcherIconBg,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
      label: 'res/drawable/ic_launcher_foreground.xml',
      language: 'xml',
      content: launcherIconFg,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      label: 'res/mipmap-anydpi-v26/ic_launcher.xml',
      language: 'xml',
      content: adaptiveIconXml,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      label: 'res/mipmap-anydpi-v26/ic_launcher_round.xml',
      language: 'xml',
      content: adaptiveIconXml,
    },
    {
      path: 'README_APK_BUILD.md',
      label: 'README_APK_BUILD.md',
      language: 'markdown',
      content: readmeMd,
    },
  ];
}

function buildAndroidWebViewAssetHtml(appName: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${appName}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
    body { background: #0B0B0D; color: #F4F4F5; min-height: 100vh; padding: 16px; }
    .card { background: #16161A; border: 1px solid #27272A; border-radius: 16px; padding: 16px; margin-bottom: 14px; }
    .header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .brand span { color: #F5B041; }
    .email-box { background: #0B0B0D; border: 1px solid #3F3F46; border-radius: 12px; padding: 12px; font-family: monospace; font-size: 14px; font-weight: 700; color: #FFFFFF; word-break: break-all; margin-bottom: 12px; }
    .row { display: flex; gap: 10px; }
    .btn { flex: 1; border: none; border-radius: 12px; padding: 13px 16px; font-size: 14px; font-weight: 800; cursor: pointer; }
    .btn-gold { background: linear-gradient(135deg, #F8C471, #D4AF37); color: #0B0B0D; }
    .btn-dark { background: #202026; color: #F5B041; border: 1px solid rgba(245,176,65,0.4); }
    .muted { font-size: 12px; color: #A1A1AA; margin-bottom: 8px; }
    .msg { background: #0B0B0D; border: 1px solid #27272A; border-radius: 12px; padding: 12px; margin-top: 8px; }
    .otp { display: inline-block; margin-top: 6px; padding: 4px 10px; border-radius: 8px; background: rgba(16,185,129,0.18); color: #34D399; font-family: monospace; font-weight: 700; font-size: 13px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">${appName.replace('MAIL', '')}<span>MAIL</span></div>
    <button id="overlayBtn" class="btn btn-dark" style="flex:0 0 auto;padding:8px 14px;font-size:12px" onclick="launchOverlay()">Enable SET Overlay</button>
  </div>

  <div class="card">
    <div class="muted">Active Temporary Email (1-Tap Copy)</div>
    <div id="emailDisplay" class="email-box" onclick="copyCurrent()">Preparing email...</div>
    <div class="row">
      <button class="btn btn-gold" onclick="generateAndCopy()">SET</button>
      <button class="btn btn-dark" onclick="copyCurrent()">Copy</button>
    </div>
    <div class="muted" style="margin-top:10px;margin-bottom:0;">
      Tip: অন্য অ্যাপের ওপর গোল <strong>SET</strong> বাটনে ১ বার ট্যাপ করলে নতুন মেইল কপি হবে, আর চেপে ধরলে (Long-press) ফ্লোটিং ইনবক্স খুলবে।
    </div>
  </div>

  <div class="card">
    <div class="row" style="align-items:center;justify-content:space-between;margin-bottom:8px;">
      <strong style="font-size:14px">Inbox</strong>
      <button class="btn btn-dark" style="flex:0 0 auto;padding:6px 12px;font-size:12px" onclick="pollInbox()">Refresh</button>
    </div>
    <div id="inboxList" class="muted">Waiting for incoming emails...</div>
  </div>

  <script>
    const API = 'https://api.mail.tm';
    let currentEmail = '';
    let currentToken = '';
    const seen = new Set();

    window.onNativeOverlayPermission = function(granted) {
      const btn = document.getElementById('overlayBtn');
      if (btn) {
        btn.textContent = granted ? 'SET Overlay Active' : 'Enable SET Overlay';
      }
    };

    function nativeCopy(label, text) {
      if (window.AndroidOverlayBridge && window.AndroidOverlayBridge.copyText) {
        window.AndroidOverlayBridge.copyText(label, text);
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(function(){});
      }
    }

    function launchOverlay() {
      if (window.AndroidOverlayBridge && window.AndroidOverlayBridge.requestOverlayPermission) {
        window.AndroidOverlayBridge.requestOverlayPermission();
      }
    }

    function copyCurrent() {
      if (currentEmail) nativeCopy('SET_MAIL', currentEmail);
    }

    async function generateAndCopy() {
      const stamp = Date.now().toString(36).slice(-4);
      const rand = Math.floor(10000 + Math.random() * 89999);
      try {
        const dRes = await fetch(API + '/domains');
        const dData = await dRes.json();
        const domain = (dData['hydra:member'] && dData['hydra:member'][0]) ? dData['hydra:member'][0].domain : 'mail.tm';
        const addr = 'set.' + stamp + rand + '@' + domain;
        const pwd = 'SetMail#' + rand;
        await fetch(API + '/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: addr, password: pwd }) });
        const tRes = await fetch(API + '/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: addr, password: pwd }) });
        const tData = await tRes.json();
        currentEmail = addr;
        currentToken = tData.token || '';
        seen.clear();
        document.getElementById('emailDisplay').textContent = addr;
        document.getElementById('inboxList').innerHTML = 'Waiting for incoming emails...';
        if (window.AndroidOverlayBridge && window.AndroidOverlayBridge.syncActiveAccount) {
          window.AndroidOverlayBridge.syncActiveAccount(currentEmail, currentToken);
        }
        nativeCopy('SET_MAIL', addr);
      } catch (e) {
        currentEmail = 'set.' + stamp + rand + '@setmail.io';
        document.getElementById('emailDisplay').textContent = currentEmail;
        nativeCopy('SET_MAIL', currentEmail);
      }
    }

    async function pollInbox() {
      if (!currentToken) return;
      try {
        const res = await fetch(API + '/messages', { headers: { Authorization: 'Bearer ' + currentToken } });
        const data = await res.json();
        const items = data['hydra:member'] || [];
        const box = document.getElementById('inboxList');
        if (items.length === 0) return;
        box.innerHTML = '';
        for (const item of items) {
          const otpMatch = ((item.subject || '') + ' ' + (item.intro || '')).match(/\\b(\\d{4,8})\\b/);
          const otp = otpMatch ? otpMatch[1] : '';
          if (!seen.has(item.id) && otp) {
            seen.add(item.id);
            nativeCopy('SET_MAIL_OTP', otp);
          }
          const div = document.createElement('div');
          div.className = 'msg';
          div.innerHTML = '<div style="font-size:12px;color:#F5B041;font-weight:700">' + (item.from && item.from.address ? item.from.address : 'Sender') + '</div>' +
            '<div style="font-size:13px;color:#FFF;margin-top:2px">' + (item.subject || '(No Subject)') + '</div>' +
            (otp ? '<span class="otp">OTP: ' + otp + '</span>' : '');
          box.appendChild(div);
        }
      } catch (e) {}
    }

    generateAndCopy();
    setInterval(pollInbox, 5000);
  </script>
</body>
</html>
`;
}

export async function downloadAndroidApkZip(config: ApkBuildConfig): Promise<void> {
  const files = buildAndroidFiles(config);
  const zip = new JSZip();

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  zip.file('app/proguard-rules.pro', '# Add project specific ProGuard rules here.\n');

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const safeName = (config.appName.trim() || 'SET_MAIL').replace(/\s+/g, '_');
  anchor.href = url;
  anchor.download = `${safeName}_Android_APK_Project.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
