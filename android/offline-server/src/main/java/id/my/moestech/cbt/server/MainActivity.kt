package id.my.moestech.cbt.server

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.google.android.material.chip.Chip
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import id.my.moestech.cbt.server.databinding.ActivityMainBinding
import kotlinx.coroutines.launch
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private var batteryPromptShownThisSession = false
    private var pendingAutoOpenAdmin = false
    private var lastRenderedQrUrl: String? = null

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ ->
            proceedStartServerWithBatteryCheck()
        }

    private val batterySettingsLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            refreshBatteryStatusUi()
        }

    private val backupDbLauncher =
        registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
            if (uri == null) return@registerForActivityResult
            val dbFile = File(File(filesDir, "moes-cbt-data"), "moes-cbt.db")
            if (!dbFile.exists()) {
                Toast.makeText(
                    this,
                    "Database belum terbentuk. Nyalakan server terlebih dahulu.",
                    Toast.LENGTH_LONG
                ).show()
                return@registerForActivityResult
            }
            val copied = runCatching {
                contentResolver.openOutputStream(uri)?.use { out ->
                    dbFile.inputStream().use { inp -> inp.copyTo(out) }
                }
                true
            }.getOrDefault(false)

            Toast.makeText(
                this,
                if (copied) "Backup database berhasil disimpan." else "Gagal menyimpan backup database.",
                Toast.LENGTH_LONG
            ).show()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars = false
        binding = ActivityMainBinding.inflate(layoutInflater)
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

        val dbPath = File(File(filesDir, "moes-cbt-data"), "moes-cbt.db").absolutePath
        binding.txtDbPath.text = "Lokasi data: $dbPath"

        setupListeners()
        setupOemCard()
        refreshBatteryStatusUi()
        observeServerState()

        if (runCatching { RustServerBridge.nativeIsRunning() }.getOrDefault(false)) {
            val port = runCatching { RustServerBridge.nativeGetPort() }.getOrDefault(8080)
            val endpoints = NetworkHelper.getLocalIpv4Endpoints().map {
                ServerUiEndpoint("${it.label} (${it.ip})", "http://${it.ip}:$port")
            }
            ServerStateHolder.update {
                it.copy(
                    running = true,
                    port = port,
                    endpoints = endpoints,
                    dataDir = File(filesDir, "moes-cbt-data").absolutePath
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        refreshBatteryStatusUi()
    }

    private fun setupListeners() {
        binding.btnToggleServer.setOnClickListener {
            val running = ServerStateHolder.state.value.running
            if (running) {
                ServerForegroundService.stop(this)
            } else {
                startServerFlow()
            }
        }

        binding.btnCopyUrl.setOnClickListener {
            val url = ServerStateHolder.state.value.activeUrl ?: return@setOnClickListener
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Moes CBT URL", url))
            Toast.makeText(this, "Alamat $url disalin.", Toast.LENGTH_SHORT).show()
        }

        binding.btnOpenAdmin.setOnClickListener {
            val port = ServerStateHolder.state.value.port
            startActivity(AdminWebViewActivity.createIntent(this, port))
        }

        binding.btnRequestBatteryExempt.setOnClickListener {
            batterySettingsLauncher.launch(BatteryGuardHelper.buildIgnoreBatteryOptimizationIntent(this))
        }

        binding.btnOpenOemBattery.setOnClickListener {
            BatteryGuardHelper.openOemBatterySettings(this)
        }

        binding.switchKeepScreenOn.setOnCheckedChangeListener { _, _ ->
            applyScreenGuardFlags(ServerStateHolder.state.value.running)
        }

        binding.switchDimScreen.setOnCheckedChangeListener { _, _ ->
            applyScreenGuardFlags(ServerStateHolder.state.value.running)
        }

        binding.btnBackupDb.setOnClickListener {
            val stamp = SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(Date())
            backupDbLauncher.launch("moes-cbt-backup-$stamp.db")
        }
    }

    private fun startServerFlow() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                return
            }
        }
        proceedStartServerWithBatteryCheck()
    }

    private fun proceedStartServerWithBatteryCheck() {
        if (!BatteryGuardHelper.isIgnoringBatteryOptimizations(this) && !batteryPromptShownThisSession) {
            batteryPromptShownThisSession = true
            val oem = BatteryGuardHelper.detectOemProfile()
            MaterialAlertDialogBuilder(this)
                .setTitle("Matikan Pembatasan Baterai (Rekomendasi)")
                .setMessage(
                    "Agar server ujian di HP ${oem.displayBrand} tidak dimatikan oleh Doze Mode saat layar mati, izinkan Moes CBT Server Mini berjalan tanpa pembatasan baterai."
                )
                .setPositiveButton("Izinkan Sekarang") { _, _ ->
                    pendingAutoOpenAdmin = binding.switchAutoOpenAdmin.isChecked
                    batterySettingsLauncher.launch(BatteryGuardHelper.buildIgnoreBatteryOptimizationIntent(this))
                    ServerForegroundService.start(this)
                }
                .setNegativeButton("Jalankan Langsung") { _, _ ->
                    pendingAutoOpenAdmin = binding.switchAutoOpenAdmin.isChecked
                    ServerForegroundService.start(this)
                }
                .show()
            return
        }
        pendingAutoOpenAdmin = binding.switchAutoOpenAdmin.isChecked
        ServerForegroundService.start(this)
    }

    private fun observeServerState() {
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                ServerStateHolder.state.collect { state ->
                    renderServerState(state)
                }
            }
        }
    }

    private fun renderServerState(state: ServerUiState) {
        applyScreenGuardFlags(state.running)

        if (!state.errorMessage.isNullOrBlank()) {
            binding.txtServerError.text = state.errorMessage
            binding.txtServerError.visibility = View.VISIBLE
        } else {
            binding.txtServerError.visibility = View.GONE
        }

        if (state.running) {
            binding.txtStatusPill.text = "SERVER AKTIF"
            binding.txtStatusPill.setBackgroundColor(getColor(R.color.success_bg))
            binding.txtStatusPill.setTextColor(getColor(R.color.success_ink))

            binding.btnToggleServer.text = "Hentikan Server"
            binding.btnToggleServer.backgroundTintList =
                ContextCompat.getColorStateList(this, R.color.danger)
            binding.txtControlDesc.text =
                "Server berjalan di port ${state.port}. Siswa dapat Scan QR di bawah atau buka Exam Browser untuk Auto-Discovery."

            binding.cardActiveServer.visibility = View.VISIBLE
            renderEndpointChips(state)

            val activeUrl = state.activeUrl ?: "http://127.0.0.1:${state.port}"
            binding.txtActiveUrl.text = activeUrl
            if (activeUrl != lastRenderedQrUrl) {
                lastRenderedQrUrl = activeUrl
                QrCodeGenerator.generate(activeUrl, 512)?.let { bmp ->
                    binding.imgServerQr.setImageBitmap(bmp)
                }
            }

            if (pendingAutoOpenAdmin) {
                pendingAutoOpenAdmin = false
                if (binding.switchAutoOpenAdmin.isChecked) {
                    startActivity(AdminWebViewActivity.createIntent(this, state.port))
                }
            }
        } else {
            binding.txtStatusPill.text = "SERVER OFF"
            binding.txtStatusPill.setBackgroundColor(getColor(R.color.warning_bg))
            binding.txtStatusPill.setTextColor(getColor(R.color.warning_ink))

            binding.btnToggleServer.text = "Mulai Server Offline"
            binding.btnToggleServer.backgroundTintList =
                ContextCompat.getColorStateList(this, R.color.teal_accent)
            binding.txtControlDesc.text =
                "Nyalakan Hotspot HP atau sambungkan ke Wi-Fi kelas, lalu tekan Mulai Server agar siswa dapat langsung terhubung."

            binding.cardActiveServer.visibility = View.GONE
            lastRenderedQrUrl = null
        }
    }

    private fun renderEndpointChips(state: ServerUiState) {
        val group = binding.chipGroupUrls
        group.removeAllViews()
        if (state.endpoints.size <= 1) {
            group.visibility = View.GONE
            return
        }
        group.visibility = View.VISIBLE
        state.endpoints.forEachIndexed { idx, ep ->
            val chip = Chip(this).apply {
                text = ep.label
                isCheckable = true
                isChecked = idx == state.selectedIndex
                setOnClickListener {
                    ServerStateHolder.selectUrl(idx)
                }
            }
            group.addView(chip)
        }
    }

    private fun applyScreenGuardFlags(isRunning: Boolean) {
        if (isRunning && binding.switchKeepScreenOn.isChecked) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        val lp = window.attributes
        lp.screenBrightness = if (isRunning && binding.switchDimScreen.isChecked) {
            0.08f
        } else {
            WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
        window.attributes = lp
    }

    private fun setupOemCard() {
        val oem = BatteryGuardHelper.detectOemProfile()
        binding.txtOemTitle.text = oem.title
        binding.txtOemGuide.text = oem.guidance
        binding.btnOpenOemBattery.text = "Buka Pengaturan Baterai ${oem.displayBrand}"
    }

    private fun refreshBatteryStatusUi() {
        val exempt = BatteryGuardHelper.isIgnoringBatteryOptimizations(this)
        if (exempt) {
            binding.txtBatteryStatusBadge.text = "Bebas Pembatasan ✓"
            binding.txtBatteryStatusBadge.setBackgroundColor(getColor(R.color.success_bg))
            binding.txtBatteryStatusBadge.setTextColor(getColor(R.color.success_ink))
            binding.btnRequestBatteryExempt.isEnabled = false
            binding.btnRequestBatteryExempt.text = "Optimasi Baterai Sudah Dimatikan"
        } else {
            binding.txtBatteryStatusBadge.text = "Masih Dibatasi ⚠"
            binding.txtBatteryStatusBadge.setBackgroundColor(getColor(R.color.warning_bg))
            binding.txtBatteryStatusBadge.setTextColor(getColor(R.color.warning_ink))
            binding.btnRequestBatteryExempt.isEnabled = true
            binding.btnRequestBatteryExempt.text = "Matikan Optimasi Baterai Android"
        }
    }
}
