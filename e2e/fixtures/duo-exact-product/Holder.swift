import XCTest
import Security
import CryptoKit
@testable import Thi360

final class HolderPreflightTests: XCTestCase {
    func testAppCanSignWithExactlyThePinnedSimulatorIdentity() throws {
        let url = try XCTUnwrap(URL(string: "http://127.0.0.1:24106"))
        let config = try XCTUnwrap(NativeEnrollment.load(for: url))
        var items: CFTypeRef?
        let query: [CFString: Any] = [kSecClass: kSecClassIdentity, kSecReturnRef: true,
             kSecMatchLimit: kSecMatchLimitAll, kSecUseAuthenticationUI: kSecUseAuthenticationUIFail]
        XCTAssertEqual(SecItemCopyMatching(query as CFDictionary, &items), errSecSuccess)
        let matches = try XCTUnwrap(items as? [SecIdentity]).filter { identity in
            var leaf: SecCertificate?
            guard SecIdentityCopyCertificate(identity, &leaf) == errSecSuccess, let leaf else { return false }
            return SHA256.hash(data: SecCertificateCopyData(leaf) as Data).map { String(format:"%02x",$0) }.joined() == config.certificateSHA256
        }
        XCTAssertEqual(matches.count, 1)
        let identity = try XCTUnwrap(matches.first)
        var key: SecKey?
        XCTAssertEqual(SecIdentityCopyPrivateKey(identity, &key), errSecSuccess)
        let privateRef = try XCTUnwrap(key)
        let challenge = Data(UUID().uuidString.utf8) as CFData
        let sig = try XCTUnwrap(SecKeyCreateSignature(privateRef, .ecdsaSignatureMessageX962SHA256, challenge, nil))
        let pub = try XCTUnwrap(SecKeyCopyPublicKey(privateRef))
        XCTAssertTrue(SecKeyVerifySignature(pub, .ecdsaSignatureMessageX962SHA256, challenge, sig, nil))
    }
}
