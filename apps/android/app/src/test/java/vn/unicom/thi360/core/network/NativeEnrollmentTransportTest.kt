package vn.unicom.thi360.core.network

import java.io.IOException
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import vn.unicom.thi360.core.network.generated.api.AuthApi
import vn.unicom.thi360.core.network.generated.api.MySupportControllerApi
import vn.unicom.thi360.core.network.generated.infrastructure.ApiClient
import vn.unicom.thi360.core.network.generated.model.MobileLoginRequest
import vn.unicom.thi360.core.network.generated.model.MobileRefreshRequest

class NativeEnrollmentTransportTest {
    @Test fun unavailableIssuerPreservesLoginAndRefreshButStopsIntake() =
        assertIssuerFailureStaysContained(IOException("Enrollment service unavailable"))

    @Test fun malformedIssuerOutputIsContainedLikeAnUnavailableIssuer() =
        assertIssuerFailureStaysContained(IllegalArgumentException("Malformed enrollment material"))

    @Test fun unreachableIssuerReadsAsLostConnectivity() = runBlocking {
        val server = MockWebServer()
        server.start()
        try {
            val origin = server.url("/")
            val client = OkHttpClient.Builder().addNetworkInterceptor(PresentationInterceptor(origin) {
                throw java.net.ConnectException("Issuer unreachable")
            }).retryOnConnectionFailure(false).build()
            val support = ApiClient(baseUrl = origin.toString(), callFactory = client).createService(MySupportControllerApi::class.java)
            val failure = runCatching { support.getMySupportIntakeState() }.exceptionOrNull()
            assertTrue(failure is java.net.ConnectException)
            assertEquals(0, server.requestCount)
        } finally { server.shutdown() }
    }

    private fun assertIssuerFailureStaysContained(cause: Exception) = runBlocking {
        val server = MockWebServer()
        server.start()
        try {
            val origin = server.url("/")
            val client = OkHttpClient.Builder().addNetworkInterceptor(PresentationInterceptor(origin) {
                throw cause
            }).retryOnConnectionFailure(false).build()
            val api = ApiClient(baseUrl = origin.toString(), callFactory = client)
            val auth = api.createService(AuthApi::class.java)
            repeat(2) { server.enqueue(MockResponse().setResponseCode(401)) }
            assertEquals(401, auth.mobileLogin(MobileLoginRequest("fixture","unused")).code())
            assertEquals(401, auth.mobileRefresh(MobileRefreshRequest("unused")).code())
            val paths = listOf("/api/v1/auth/mobile/login","/api/v1/auth/mobile/refresh")
            for (path in paths) {
                val received = server.takeRequest()
                assertEquals(path, received.path)
                assertNull(received.getHeader("Thi360-Client-Proof"))
            }
            val support = api.createService(MySupportControllerApi::class.java)
            val failure = runCatching { support.getMySupportIntakeState() }.exceptionOrNull()
            assertTrue(failure is SupportPresentationUnavailable)
            assertEquals(2, server.requestCount)
        } finally { server.shutdown() }
    }
}
