package id.my.moestech.cbt.server

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import java.util.Locale

data class OemBatteryProfile(
    val id: String,
    val displayBrand: String,
    val needsExtraOemSetting: Boolean,
    val title: String,
    val guidance: String
)

object BatteryGuardHelper {

    fun isIgnoringBatteryOptimizations(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    @SuppressLint("BatteryLife")
    fun buildIgnoreBatteryOptimizationIntent(context: Context): Intent {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val direct = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:${context.packageName}")
            }
            if (direct.resolveActivity(context.packageManager) != null) {
                return direct
            }
            val listIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            if (listIntent.resolveActivity(context.packageManager) != null) {
                return listIntent
            }
        }
        return buildAppDetailsIntent(context)
    }

    fun buildAppDetailsIntent(context: Context): Intent {
        return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
        }
    }

    fun detectOemProfile(
        manufacturer: String = Build.MANUFACTURER.orEmpty(),
        brand: String = Build.BRAND.orEmpty()
    ): OemBatteryProfile {
        val combined = "$manufacturer $brand".lowercase(Locale.US)
        return when {
            combined.contains("xiaomi") || combined.contains("redmi") || combined.contains("poco") ->
                OemBatteryProfile(
                    id = "xiaomi",
                    displayBrand = "Xiaomi / Redmi / POCO",
                    needsExtraOemSetting = true,
                    title = "Pengaturan Tambahan MIUI / HyperOS",
                    guidance = "Agar server tidak dimatikan saat layar redup: buka Pengaturan Aplikasi → Penghemat Baterai → pilih 'Tidak ada pembatasan', lalu aktifkan 'Mulai otomatis (Autostart)'."
                )

            combined.contains("oppo") || combined.contains("realme") || combined.contains("oneplus") ->
                OemBatteryProfile(
                    id = "oppo",
                    displayBrand = "Oppo / Realme / OnePlus",
                    needsExtraOemSetting = true,
                    title = "Pengaturan Tambahan ColorOS / Realme UI",
                    guidance = "Buka Pengaturan Aplikasi → Penggunaan Baterai → izinkan 'Aktivitas latar belakang' dan aktifkan 'Izinkan peluncuran otomatis'."
                )

            combined.contains("vivo") || combined.contains("iqoo") ->
                OemBatteryProfile(
                    id = "vivo",
                    displayBrand = "Vivo / iQOO",
                    needsExtraOemSetting = true,
                    title = "Pengaturan Tambahan FuntouchOS / OriginOS",
                    guidance = "Buka Info Aplikasi → Baterai → pilih 'Tidak dibatasi' / 'Konsumsi daya latar belakang tinggi'."
                )

            combined.contains("samsung") ->
                OemBatteryProfile(
                    id = "samsung",
                    displayBrand = "Samsung OneUI",
                    needsExtraOemSetting = true,
                    title = "Pengaturan Baterai Samsung",
                    guidance = "Buka Info Aplikasi → Baterai → pilih 'Tidak dibatasi (Unrestricted)' agar Samsung tidak menidurkan server."
                )

            else ->
                OemBatteryProfile(
                    id = "generic",
                    displayBrand = manufacturer.ifBlank { "Android" },
                    needsExtraOemSetting = false,
                    title = "Rekomendasi Mode Siaga",
                    guidance = "Untuk ujian 60–90 menit, aktifkan opsi 'Jaga layar tetap menyala' + 'Mode Redup' sambil mengisi daya agar koneksi siswa stabil."
                )
        }
    }

    fun openOemBatterySettings(context: Context): Boolean {
        val profile = detectOemProfile()
        val candidates = when (profile.id) {
            "xiaomi" -> listOf(
                ComponentName("com.miui.powerkeeper", "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"),
                ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
            )
            "oppo" -> listOf(
                ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
                ComponentName("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerControlActivity"),
                ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity")
            )
            "vivo" -> listOf(
                ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"),
                ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")
            )
            else -> emptyList()
        }

        for (cn in candidates) {
            val intent = Intent().apply {
                component = cn
                putExtra("package_name", context.packageName)
                putExtra("package_label", context.getString(R.string.app_name))
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (intent.resolveActivity(context.packageManager) != null) {
                val launched = runCatching {
                    context.startActivity(intent)
                    true
                }.getOrDefault(false)
                if (launched) return true
            }
        }

        return runCatching {
            context.startActivity(buildAppDetailsIntent(context))
            true
        }.getOrDefault(false)
    }
}
