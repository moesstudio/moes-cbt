package id.my.moestech.cbt.exambrowser

import android.content.Intent
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import id.my.moestech.cbt.exambrowser.databinding.ActivityLauncherBinding
import id.my.moestech.cbt.exambrowser.databinding.ItemDiscoveredServerBinding
import kotlinx.coroutines.launch

class LauncherActivity : AppCompatActivity() {

    private lateinit var binding: ActivityLauncherBinding
    private lateinit var prefs: ServerPrefs

    private val qrLauncher = registerForActivityResult(ScanContract()) { result ->
        val raw = result.contents?.trim() ?: return@registerForActivityResult
        val parsed = ServerUrlUtils.parseQrPayload(raw)
        if (parsed == null) {
            Toast.makeText(
                this,
                "QR Code tidak valid sebagai alamat server Moes CBT.",
                Toast.LENGTH_LONG
            ).show()
            return@registerForActivityResult
        }
        connectToServer(parsed.url, parsed.label)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars = false
        binding = ActivityLauncherBinding.inflate(layoutInflater)
        setContentView(binding.root)

        val baseLeft = binding.root.paddingLeft
        val baseTop = binding.root.paddingTop
        val baseRight = binding.root.paddingRight
        val baseBottom = binding.root.paddingBottom
        ViewCompat.setOnApplyWindowInsetsListener(binding.root) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(
                baseLeft + bars.left,
                baseTop + bars.top,
                baseRight + bars.right,
                baseBottom + bars.bottom
            )
            insets
        }

        prefs = ServerPrefs(this)
        setupClickListeners()
        refreshLastServerCard()
        scanLanServers()
    }

    override fun onResume() {
        super.onResume()
        refreshLastServerCard()
    }

    private fun setupClickListeners() {
        binding.btnScanQr.setOnClickListener {
            val options = ScanOptions().apply {
                setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                setPrompt("Arahkan kamera ke QR Code Server Moes CBT")
                setBeepEnabled(true)
                setOrientationLocked(true)
                setCaptureActivity(PortraitCaptureActivity::class.java)
            }
            qrLauncher.launch(options)
        }

        binding.btnRescanLan.setOnClickListener {
            scanLanServers()
        }

        binding.chipCloudPreset.setOnClickListener {
            binding.edtServerUrl.setText(getString(R.string.default_cloud_url))
        }

        binding.chipDemoPreset.setOnClickListener {
            binding.edtServerUrl.setText(getString(R.string.default_demo_url))
        }

        binding.btnConnectManual.setOnClickListener {
            submitManualUrl()
        }

        binding.edtServerUrl.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                submitManualUrl()
                true
            } else {
                false
            }
        }
    }

    private fun refreshLastServerCard() {
        val last = prefs.getLastServer()
        if (last == null) {
            binding.cardLastServer.visibility = View.GONE
            return
        }
        binding.cardLastServer.visibility = View.VISIBLE
        binding.txtLastLabel.text = last.label
        binding.txtLastUrl.text = last.url
        binding.btnResumeLast.setOnClickListener {
            connectToServer(last.url, last.label)
        }
        binding.btnForgetLast.setOnClickListener {
            prefs.clearLastServer()
            refreshLastServerCard()
        }
    }

    private fun scanLanServers() {
        binding.layoutDiscoveryProgress.visibility = View.VISIBLE
        binding.txtDiscoveryEmpty.visibility = View.GONE
        binding.btnRescanLan.isEnabled = false
        binding.containerDiscoveredServers.removeAllViews()

        lifecycleScope.launch {
            val servers = LanDiscoveryClient.discoverServers(this@LauncherActivity)
            binding.layoutDiscoveryProgress.visibility = View.GONE
            binding.btnRescanLan.isEnabled = true

            if (servers.isEmpty()) {
                binding.txtDiscoveryEmpty.visibility = View.VISIBLE
                return@launch
            }

            binding.txtDiscoveryEmpty.visibility = View.GONE
            val inflater = LayoutInflater.from(this@LauncherActivity)
            for (srv in servers) {
                val itemBinding = ItemDiscoveredServerBinding.inflate(
                    inflater,
                    binding.containerDiscoveredServers,
                    false
                )
                itemBinding.txtServerName.text = srv.name
                itemBinding.txtServerAddress.text = srv.url
                itemBinding.txtServerPlatform.text = when (srv.platform.lowercase()) {
                    "android" -> "Server Mini HP"
                    "windows", "macos", "linux" -> "Server PC"
                    else -> "Server LAN"
                }
                itemBinding.root.setOnClickListener {
                    connectToServer(srv.url, srv.name)
                }
                binding.containerDiscoveredServers.addView(itemBinding.root)
            }
        }
    }

    private fun submitManualUrl() {
        val raw = binding.edtServerUrl.text?.toString().orEmpty()
        val normalized = ServerUrlUtils.normalizeServerUrl(raw)
        if (normalized == null) {
            Toast.makeText(
                this,
                "Masukkan URL atau IP server yang valid (contoh: 192.168.1.10:8080).",
                Toast.LENGTH_SHORT
            ).show()
            return
        }
        connectToServer(normalized, null)
    }

    private fun connectToServer(url: String, label: String?) {
        prefs.saveLastServer(url, label)
        val intent = Intent(this, ExamActivity::class.java).apply {
            putExtra(ExamActivity.EXTRA_SERVER_URL, url)
            putExtra(
                ExamActivity.EXTRA_SERVER_LABEL,
                label ?: ServerUrlUtils.extractHost(url)
            )
        }
        startActivity(intent)
    }
}
