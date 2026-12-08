import Foundation
import XCTest
@testable import Thi360

final class SupportChannelTests: XCTestCase {
    func testEnrollmentReadsLiteralPlistURLsAndRequiresTLSAndAHexPin() throws {
        var fields = ["apiOrigin":"http://127.0.0.1:23106", "issuer":"https://127.0.0.1:23842/presentation",
                      "certificateSHA256":String(repeating: "ab", count: 32)]
        func decode() throws -> NativeEnrollment {
            let data = try PropertyListSerialization.data(fromPropertyList: fields, format: .xml, options: 0)
            return try PropertyListDecoder().decode(NativeEnrollment.self, from: data)
        }
        let config = try decode()
        XCTAssertEqual(config.apiOrigin.absoluteString, fields["apiOrigin"])
        XCTAssertEqual(config.issuer.absoluteString, fields["issuer"])
        fields["issuer"] = "http://127.0.0.1:23842/presentation"
        XCTAssertThrowsError(try decode())
        fields["issuer"] = config.issuer.absoluteString
        fields["certificateSHA256"] = String(repeating: "g", count: 64)
        XCTAssertThrowsError(try decode())
    }

    func testRedirectPolicyUsesOneSessionThatNeverCachesOrKeepsCookies() {
        XCTAssertTrue(NativeRedirectPolicy.session === NativeRedirectPolicy.session)
        let config = NativeRedirectPolicy.session.configuration
        XCTAssertNil(config.urlCache)
        XCTAssertNil(config.httpCookieStorage)
        XCTAssertFalse(config.httpShouldSetCookies)
        XCTAssertTrue(NativeRedirectPolicy.session.delegate is NativeRedirectPolicy)
    }

    func testPresentationUsesOnlyTheSessionIdentifier() {
        let payload=Data(#"{"sid":"session-A","sub":"user-A","secret":"not-for-issuer"}"#.utf8).base64EncodedString()
        XCTAssertEqual(NativePrincipal.fromToken("header."+payload+".sig"),.session("session-A"))
        XCTAssertNil(NativePrincipal.fromToken("not-a-token"))
        XCTAssertNil(NativePrincipal.fromToken("header.e30.sig"))
    }

    func testEvidenceTypeSizeAndCount() throws {
        let header = Data([137,80,78,71,13,10,26,10])
        var full = header
        full.append(Data(count: SupportMedia.maxBytes - full.count))
        XCTAssertEqual(try SupportMedia.inspect(bytes: full, extension: "PNG"), .png)
        full.append(0)
        XCTAssertThrowsError(try SupportMedia.inspect(bytes: full, extension: "png"))
        XCTAssertThrowsError(try SupportMedia.inspect(bytes: header, extension: "pdf"))
        XCTAssertThrowsError(try SupportMedia.inspect(bytes: Data(), extension: "jpg"))
        XCTAssertEqual(try SupportMedia.inspect(bytes: Data("%PDF-1.7".utf8), extension: "pdf"), .pdf)
        XCTAssertEqual(try SupportMedia.inspect(bytes: Data([255,216,255]), extension: "jpeg"), .jpeg)
        var msg = SupportIntent(category: .other, text: "Fixture", source: nil, relatedTicketID: nil)
        msg.attachments = (0..<3).map { .init(id: String($0), suffix: "png", fileID: UUID(), state: "READY") }
        XCTAssertNoThrow(try msg.validate())
        msg.attachments.append(.init(id: "four", suffix: "pdf", fileID: UUID(), state: "READY"))
        XCTAssertThrowsError(try msg.validate())
        msg.attachments.removeAll()
        XCTAssertNoThrow(try msg.validate())
        msg.attachments = [.init(id: "pending", suffix: "png", fileID: UUID(), state: "PENDING")]
        XCTAssertThrowsError(try msg.validate())
    }
}
