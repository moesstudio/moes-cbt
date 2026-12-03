package id.my.moestech.cbt.server

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BatteryGuardHelperTest {

    @Test
    fun detectsChineseOemsCorrectly() {
        val xiaomi = BatteryGuardHelper.detectOemProfile("Xiaomi", "Redmi")
        assertEquals("xiaomi", xiaomi.id)
        assertTrue(xiaomi.needsExtraOemSetting)

        val poco = BatteryGuardHelper.detectOemProfile("Xiaomi", "POCO")
        assertEquals("xiaomi", poco.id)

        val oppo = BatteryGuardHelper.detectOemProfile("OPPO", "realme")
        assertEquals("oppo", oppo.id)
        assertTrue(oppo.needsExtraOemSetting)

        val vivo = BatteryGuardHelper.detectOemProfile("vivo", "iQOO")
        assertEquals("vivo", vivo.id)
        assertTrue(vivo.needsExtraOemSetting)

        val samsung = BatteryGuardHelper.detectOemProfile("samsung", "samsung")
        assertEquals("samsung", samsung.id)
        assertTrue(samsung.needsExtraOemSetting)

        val pixel = BatteryGuardHelper.detectOemProfile("Google", "google")
        assertEquals("generic", pixel.id)
        assertFalse(pixel.needsExtraOemSetting)
    }

    @Test
    fun prioritizesHotspotOverWifi() {
        val (hotspotLabel, hotspotPriority) = NetworkHelper.classifyInterface("ap0", "192.168.43.1")
        val (wifiLabel, wifiPriority) = NetworkHelper.classifyInterface("wlan0", "192.168.1.50")
        assertEquals("Hotspot", hotspotLabel)
        assertEquals("Wi-Fi", wifiLabel)
        assertTrue(hotspotPriority < wifiPriority)
    }
}
