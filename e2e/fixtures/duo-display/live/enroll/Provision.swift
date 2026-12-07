import UIKit
import Security
#if HOLDER_ENROLLMENT_TEST
import XCTest

// This one-use development app has the target's bundle identifier on the disposable simulator.
// Only the self-signed leaf is exported. The permanent private key is created by Security.framework.
func der(_ tag: UInt8, _ body: Data) -> Data {
    var n=body.count, len=[UInt8]()
    if n<128 { len=[UInt8(n)] } else {
        while n>0 { len.insert(UInt8(n & 255),at:0); n >>= 8 }; len.insert(0x80|UInt8(len.count),at:0)
    }
    return Data([tag]+len)+body
}
func seq(_ fields:Data...) -> Data { der(0x30,fields.reduce(Data(),+)) }
func oid(_ bytes:[UInt8])->Data { der(0x06,Data(bytes)) }
func text(_ s:String,_ t:UInt8)->Data {der(t,Data(s.utf8))}
func provision() throws {
    let attrs:[String:Any]=[kSecAttrKeyType as String:kSecAttrKeyTypeECSECPrimeRandom,
        kSecAttrKeySizeInBits as String:256,kSecPrivateKeyAttrs as String:[
        kSecAttrIsPermanent as String:true,kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        kSecAttrApplicationTag as String:Data("UNI3010-QA".utf8)]]
    var e:Unmanaged<CFError>?
    guard let key=SecKeyCreateRandomKey(attrs as CFDictionary,&e),let pub=SecKeyCopyPublicKey(key),
          let point=SecKeyCopyExternalRepresentation(pub,&e) as Data? else { throw NSError(domain:"key",code:1) }
    let name=seq(der(0x31,seq(oid([0x55,4,3]),text("UNI3010 disposable iOS holder",0x0c))))
    let algo=seq(oid([0x2a,0x86,0x48,0xce,0x3d,4,3,2]))
    let spki=seq(seq(oid([0x2a,0x86,0x48,0xce,0x3d,2,1]),oid([0x2a,0x86,0x48,0xce,0x3d,3,1,7])),der(3,Data([0])+point))
    let fmt=DateFormatter(); fmt.locale=Locale(identifier:"en_US_POSIX"); fmt.timeZone=TimeZone(secondsFromGMT:0); fmt.dateFormat="yyMMddHHmmss'Z'"
    let now=Date();let dates=seq(text(fmt.string(from:now.addingTimeInterval(-600)),0x17),text(fmt.string(from:now.addingTimeInterval(2*86400)),0x17))
    let tbs=seq(der(2,Data([1])+point.suffix(12)),algo,name,dates,name,spki)
    guard let sig=SecKeyCreateSignature(key,.ecdsaSignatureMessageX962SHA256,tbs as CFData,&e) as Data? else { throw NSError(domain:"sig",code:2) }
    let leaf=seq(tbs,algo,der(3,Data([0])+sig))
    guard let cert=SecCertificateCreateWithData(nil,leaf as CFData) else { throw NSError(domain:"cert",code:3) }
    let st=SecItemAdd([kSecClass:kSecClassCertificate,kSecValueRef:cert] as CFDictionary,nil)
    guard st==errSecSuccess else { throw NSError(domain:"store",code:Int(st)) }
    var ref:CFTypeRef?
    let match=SecItemCopyMatching([kSecClass:kSecClassIdentity,kSecReturnRef:true,kSecMatchLimit:kSecMatchLimitAll] as CFDictionary,&ref)
    guard match==errSecSuccess, let identities=ref as? [SecIdentity], identities.contains(where: { id in
        var c:SecCertificate?; return SecIdentityCopyCertificate(id,&c)==errSecSuccess && c==cert
    }) else {throw NSError(domain:"identity",code:Int(match))}
    try leaf.write(to:URL.documentsDirectory.appendingPathComponent("holder.der"), options: .atomic)
}
final class HolderEnrollmentTests: XCTestCase {
    func testEnrollInThisAppContainer() throws {
        let file = URL.documentsDirectory.appendingPathComponent("holder.der")
        XCTAssertEqual(Bundle.main.bundleIdentifier,"vn.unicom.thi360")
        XCTAssertFalse(FileManager.default.fileExists(atPath:file.path))
        try FileManager.default.createDirectory(at:URL.documentsDirectory,withIntermediateDirectories:true)
        try provision()
        let data = try Data(contentsOf:file)
        XCTAssertTrue((1..<4096).contains(data.count))
        XCTAssertNotNil(SecCertificateCreateWithData(nil,data as CFData))
        let publicLeaf = XCTAttachment(data:data,uniformTypeIdentifier:"public.data")
        publicLeaf.name = "duo-public-holder.der"
        publicLeaf.lifetime = .keepAlways
        add(publicLeaf)
    }
}
#else
import SwiftUI
@main struct HolderApp: App {
    var body: some Scene { WindowGroup { Color.clear } }
}
#endif
