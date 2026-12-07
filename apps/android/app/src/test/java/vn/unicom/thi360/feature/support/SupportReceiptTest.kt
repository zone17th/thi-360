package vn.unicom.thi360.feature.support

import java.util.UUID
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.SocketPolicy
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import vn.unicom.thi360.core.session.SessionCleanup
import vn.unicom.thi360.core.storage.AccountScopedStore
import vn.unicom.thi360.testing.ContractFakeServer

class SupportReceiptTest {
    @get:Rule val folder = TemporaryFolder()

    @Test fun openingTitleIsOnlineOnlyEvenAfterRestart() = runTest {
        val server = ContractFakeServer(false).start()
        try {
            val id = UUID.randomUUID()
            val store = AccountScopedStore(folder.root,"learner")
            val path = "/api/v1/me/support/tickets"
            val title = "Only in the public conversation"
            server.respondJson("GET",path,200,"""{"items":[{"ticketId":"$id","category":"OTHER","state":"NEW","receivedAt":"2026-12-01T01:00:00Z","shortTitle":"$title"}],"nextCursor":null}""")
            val (live,stale) = syntheticRepo(server,store) { true }.ticketSummary()
            assertFalse(stale)
            assertEquals(title,live.items.single().shortTitle)
            assertFalse(store.readString("support-summary","list")!!.contains(title))
            server.respond("GET",path) { MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST) }
            val (cached,offline) = syntheticRepo(server,store) { true }.ticketSummary()
            assertTrue(offline)
            assertEquals(id,cached.items.single().ticketId)
            assertNull(cached.items.single().shortTitle)
        } finally { server.shutdown() }
    }

    @Test fun lostResponseRestoresByOriginalKeyForTicketAndReply() = runTest {
        val server = ContractFakeServer(false).start()
        try {
            val ticket = UUID.randomUUID()
            val base = "/api/v1/me/support"
            for (reply in listOf(false, true)) {
                fun restart(owner: String) = syntheticRepo(server, AccountScopedStore(folder.root, owner)) { true }
                val first = restart("A")
                val initial = SupportDraft(ticket = if (reply) ticket.toString() else null, text = "One submission")
                val draft = first.restore("slot", initial)
                val post = if (reply) "$base/tickets/$ticket/messages" else "$base/tickets"
                var posts = 0
                server.respond("POST", post) {
                    posts++
                    MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AFTER_REQUEST)
                }
                assertTrue(runCatching { first.send("slot", draft.key) }.isFailure)
                val second = restart("A")
                assertTrue(second.restore("slot", SupportDraft()).checking)
                assertTrue(runCatching { second.send("slot", draft.key) }.isFailure)
                val ownerB = restart("B").restore("slot", SupportDraft())
                assertNotEquals(draft.key, ownerB.key)
                assertEquals("", ownerB.text)
                val path = if (reply) "$base/tickets/$ticket/receipts/${draft.key}" else "$base/receipts/${draft.key}"
                val keyField = if (reply) "messageKey" else "requestKey"
                val json = """{"$keyField":"${draft.key}","result":"RECORDED","ticketId":"$ticket"""" +
                    (if (reply) ""","messageId":"${UUID.randomUUID()}","fileIds":[]""" else "") + "}"
                server.respondJson("GET", path, 200, json)
                assertEquals(ticket, second.reconcile("slot", draft.key))
                assertEquals(1, posts)
                SessionCleanup(folder.root).onLogout("A")
                assertTrue(runCatching { second.restore("slot", initial) }.isFailure)
            }
        } finally { server.shutdown() }
    }
}
