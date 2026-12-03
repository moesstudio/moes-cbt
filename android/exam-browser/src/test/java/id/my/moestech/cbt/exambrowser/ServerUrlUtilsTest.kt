package id.my.moestech.cbt.exambrowser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerUrlUtilsTest {

    @Test
    fun normalizeLanIpAddsHttp() {
        assertEquals("http://192.168.1.10:8080", ServerUrlUtils.normalizeServerUrl("192.168.1.10:8080/"))
        assertEquals("http://localhost:8080", ServerUrlUtils.normalizeServerUrl("localhost:8080"))
    }

    @Test
    fun normalizeDomainAddsHttps() {
        assertEquals("https://ujian.moestech.my.id", ServerUrlUtils.normalizeServerUrl("ujian.moestech.my.id/"))
        assertEquals("https://cbt.moestech.my.id", ServerUrlUtils.normalizeServerUrl("https://cbt.moestech.my.id"))
    }

    @Test
    fun rejectDangerousSchemes() {
        assertNull(ServerUrlUtils.normalizeServerUrl(""))
        assertNull(ServerUrlUtils.normalizeServerUrl("javascript:alert(1)"))
        assertNull(ServerUrlUtils.normalizeServerUrl("file:///etc/passwd"))
    }

    @Test
    fun parseJsonQrPayloadExtractsUrlAndLabel() {
        val parsed = ServerUrlUtils.parseQrPayload("""{"url":"http://192.168.43.1:8080","name":"SMAN 1 Moes"}""")
        assertEquals("http://192.168.43.1:8080", parsed?.url)
        assertEquals("SMAN 1 Moes", parsed?.label)
    }

    @Test
    fun navigationGuardBlocksExternalDomains() {
        assertTrue(ServerUrlUtils.isAllowedExamNavigation("http://192.168.1.10:8080/#/exam/123", "192.168.1.10"))
        assertTrue(ServerUrlUtils.isAllowedExamNavigation("about:blank", "192.168.1.10"))
        assertFalse(ServerUrlUtils.isAllowedExamNavigation("https://www.google.com/search?q=jawaban", "192.168.1.10"))
        assertFalse(ServerUrlUtils.isAllowedExamNavigation("intent://scan", "192.168.1.10"))
    }

    @Test
    fun buildsDirectStudentPortalUrl() {
        assertEquals(
            "http://192.168.1.10:8080/#/login",
            ServerUrlUtils.buildStudentPortalUrl("http://192.168.1.10:8080/")
        )
        assertEquals(
            "https://ujian.moestech.my.id/#/login",
            ServerUrlUtils.buildStudentPortalUrl("https://ujian.moestech.my.id")
        )
        assertEquals(
            "https://ujian.moestech.my.id/#/student",
            ServerUrlUtils.buildStudentPortalUrl("https://ujian.moestech.my.id/#/student")
        )
    }
}
