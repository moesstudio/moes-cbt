package id.my.moestech.cbt.server

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import id.my.moestech.cbt.server.databinding.ActivityAdminWebviewBinding

class AdminWebViewActivity : AppCompatActivity() {

    private lateinit var binding: ActivityAdminWebviewBinding
    private lateinit var adminUrl: String
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
            val cb = fileUploadCallback
            fileUploadCallback = null
            if (cb != null) {
                cb.onReceiveValue(uris?.toTypedArray() ?: emptyArray())
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityAdminWebviewBinding.inflate(layoutInflater)
        setContentView(binding.root)

        val port = intent.getIntExtra(EXTRA_PORT, ServerStateHolder.state.value.port.coerceAtLeast(8080))
        adminUrl = "http://127.0.0.1:$port/#/admin-login"

        applyEdgeToEdgeInsets()
        configureWebView()
        setupControls()
        setupBackHandler()

        binding.adminWebView.loadUrl(adminUrl)
    }

    private fun applyEdgeToEdgeInsets() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, binding.root).isAppearanceLightStatusBars = false

        val baseTop = binding.topAdminBar.paddingTop
        val baseLeft = binding.topAdminBar.paddingLeft
        val baseRight = binding.topAdminBar.paddingRight
        val baseBottom = binding.topAdminBar.paddingBottom

        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { rootView, insets ->
            val topBars = insets.getInsets(
                WindowInsetsCompat.Type.statusBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val navBars = insets.getInsets(WindowInsetsCompat.Type.navigationBars())
            binding.topAdminBar.setPadding(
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
        val wv = binding.adminWebView
        val settings = wv.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE

        wv.webViewClient = WebViewClient()
        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    binding.adminProgress.visibility = View.VISIBLE
                    binding.adminProgress.progress = newProgress
                } else {
                    binding.adminProgress.visibility = View.GONE
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                runCatching {
                    fileChooserLauncher.launch(arrayOf("*/*"))
                }.onFailure {
                    fileUploadCallback = null
                }
                return true
            }
        }
    }

    private fun setupControls() {
        binding.btnShowQrDialog.setOnClickListener {
            showStudentQrDialog()
        }

        binding.btnOpenExternalBrowser.setOnClickListener {
            runCatching {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(adminUrl)))
            }.onFailure {
                Toast.makeText(this, "Buka $adminUrl di browser.", Toast.LENGTH_LONG).show()
            }
        }

        binding.btnBackToServer.setOnClickListener {
            finish()
        }
    }

    private fun setupBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (binding.adminWebView.canGoBack()) {
                    binding.adminWebView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    private fun showStudentQrDialog() {
        val state = ServerStateHolder.state.value
        val activeUrl = state.activeUrl ?: "http://127.0.0.1:${state.port}"

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(48, 32, 48, 16)
        }

        val qrBmp = QrCodeGenerator.generate(activeUrl, 512)
        if (qrBmp != null) {
            val img = ImageView(this).apply {
                setImageBitmap(qrBmp)
                val size = (220 * resources.displayMetrics.density).toInt()
                layoutParams = LinearLayout.LayoutParams(size, size)
            }
            container.addView(img)
        }

        val urlText = TextView(this).apply {
            text = "$activeUrl\n\nSiswa cukup Scan QR ini atau buka Exam Browser (Auto-Discovery)."
            gravity = Gravity.CENTER
            textSize = 14f
            setPadding(0, 24, 0, 0)
        }
        container.addView(urlText)

        MaterialAlertDialogBuilder(this)
            .setTitle("QR Code Sambung Siswa")
            .setView(container)
            .setNeutralButton("Salin Alamat") { _, _ ->
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Moes CBT URL", activeUrl))
                Toast.makeText(this, "Alamat $activeUrl disalin.", Toast.LENGTH_SHORT).show()
            }
            .setPositiveButton("Tutup", null)
            .show()
    }

    override fun onDestroy() {
        fileUploadCallback?.onReceiveValue(null)
        fileUploadCallback = null
        binding.adminWebView.apply {
            stopLoading()
            destroy()
        }
        super.onDestroy()
    }

    companion object {
        const val EXTRA_PORT = "extra_port"

        fun createIntent(context: Context, port: Int): Intent {
            return Intent(context, AdminWebViewActivity::class.java).apply {
                putExtra(EXTRA_PORT, port)
            }
        }
    }
}
