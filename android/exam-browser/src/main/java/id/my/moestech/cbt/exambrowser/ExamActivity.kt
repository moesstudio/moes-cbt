package id.my.moestech.cbt.exambrowser

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import id.my.moestech.cbt.exambrowser.databinding.ActivityExamBinding

class ExamActivity : AppCompatActivity() {

    private lateinit var binding: ActivityExamBinding
    private lateinit var serverUrl: String
    private lateinit var studentPortalUrl: String
    private lateinit var serverHost: String

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Block screenshots and screen recording during exam
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        binding = ActivityExamBinding.inflate(layoutInflater)
        setContentView(binding.root)

        val rawUrl = intent.getStringExtra(EXTRA_SERVER_URL).orEmpty()
        serverUrl = ServerUrlUtils.normalizeServerUrl(rawUrl)
            ?: getString(R.string.default_cloud_url)
        studentPortalUrl = ServerUrlUtils.buildStudentPortalUrl(serverUrl)
        serverHost = ServerUrlUtils.extractHost(serverUrl)
        val label = intent.getStringExtra(EXTRA_SERVER_LABEL)
            ?.takeIf { it.isNotBlank() }
            ?: serverHost

        binding.txtExamHost.text = "Moes CBT · $label"

        applyEdgeToEdgeAndInsets()
        configureWebView()
        setupControls()
        setupBackNavigation()

        binding.examWebView.loadUrl(studentPortalUrl)
        tryStartScreenPinning(silent = true)
    }

    private fun applyEdgeToEdgeAndInsets() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, binding.root)
        controller.isAppearanceLightStatusBars = false
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.navigationBars())

        val baseTop = binding.topExamBar.paddingTop
        val baseLeft = binding.topExamBar.paddingLeft
        val baseRight = binding.topExamBar.paddingRight
        val baseBottom = binding.topExamBar.paddingBottom

        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { rootView, insets ->
            val topBars = insets.getInsets(
                WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val navBars = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
            binding.topExamBar.setPadding(
                baseLeft + topBars.left,
                baseTop + topBars.top,
                baseRight + topBars.right,
                baseBottom
            )
            rootView.setPadding(0, 0, 0, navBars.bottom)
            insets
        }
        ViewCompat.requestApplyInsets(binding.root)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val wv = binding.examWebView
        wv.isLongClickable = false
        wv.setOnLongClickListener { true }
        wv.isHapticFeedbackEnabled = false

        val settings = wv.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.allowFileAccess = false
        settings.userAgentString = "${settings.userAgentString} MoesCBT-ExamBrowser/1.0"

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    binding.examProgress.visibility = View.VISIBLE
                    binding.examProgress.progress = newProgress
                } else {
                    binding.examProgress.visibility = View.GONE
                }
            }
        }

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val target = request?.url?.toString().orEmpty()
                if (ServerUrlUtils.isAllowedExamNavigation(target, serverHost)) {
                    return false
                }
                Toast.makeText(
                    this@ExamActivity,
                    "Akses keluar ke situs lain diblokir dalam mode ujian.",
                    Toast.LENGTH_SHORT
                ).show()
                return true
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                binding.layoutErrorOverlay.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    binding.txtErrorMessage.text =
                        "Tidak dapat menjangkau $serverUrl.\nPastikan Wi-Fi sekolah terhubung dan server ujian aktif."
                    binding.layoutErrorOverlay.visibility = View.VISIBLE
                }
            }
        }
    }

    private fun setupControls() {
        binding.btnExamPin.setOnClickListener {
            if (isInLockTaskMode()) {
                runCatching { stopLockTask() }
                Toast.makeText(this, "Kunci layar dilepas.", Toast.LENGTH_SHORT).show()
            } else {
                tryStartScreenPinning(silent = false)
            }
        }

        binding.btnExamReload.setOnClickListener {
            binding.layoutErrorOverlay.visibility = View.GONE
            binding.examWebView.reload()
        }

        binding.btnExamExit.setOnClickListener {
            confirmExitExam()
        }

        binding.btnErrorRetry.setOnClickListener {
            binding.layoutErrorOverlay.visibility = View.GONE
            binding.examWebView.loadUrl(studentPortalUrl)
        }

        binding.btnErrorChangeServer.setOnClickListener {
            releaseLockTaskAndFinish()
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (binding.examWebView.canGoBack()) {
                    binding.examWebView.goBack()
                } else {
                    confirmExitExam()
                }
            }
        })
    }

    private fun isInLockTaskMode(): Boolean {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
        } else {
            @Suppress("DEPRECATION")
            am.isInLockTaskMode
        }
    }

    private fun tryStartScreenPinning(silent: Boolean) {
        try {
            if (!isInLockTaskMode()) {
                startLockTask()
            }
        } catch (_: Exception) {
            if (!silent) {
                Toast.makeText(
                    this,
                    "Fitur Pin Layar tidak didukung atau dibatasi di perangkat ini.",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun confirmExitExam() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Keluar dari Mode Ujian?")
            .setMessage("Pastikan seluruh jawaban ujian Anda sudah selesai dan dikirim sebelum keluar dari aplikasi.")
            .setNegativeButton("Tetap di Ujian", null)
            .setPositiveButton("Keluar & Ganti Server") { _, _ ->
                releaseLockTaskAndFinish()
            }
            .show()
    }

    private fun releaseLockTaskAndFinish() {
        runCatching {
            if (isInLockTaskMode()) stopLockTask()
        }
        finish()
    }

    override fun onDestroy() {
        binding.examWebView.apply {
            stopLoading()
            destroy()
        }
        super.onDestroy()
    }

    companion object {
        const val EXTRA_SERVER_URL = "extra_server_url"
        const val EXTRA_SERVER_LABEL = "extra_server_label"
    }
}
