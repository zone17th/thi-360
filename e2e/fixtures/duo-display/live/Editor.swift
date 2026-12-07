import XCTest
import Foundation

final class EditorCapture: XCTestCase {
    @MainActor func testAccountEditor() throws {
        continueAfterFailure=false
        let env=ProcessInfo.processInfo.environment
        func field(_ k:String) throws -> String { try XCTUnwrap(env[k] ?? env["TEST_RUNNER_"+k]) }
        let run=try field("POSE_RUN"), user=try field("HT_A_USER"), pw=try field("HT_A_PASSWORD")
        let loc=try field("POSE_LOCALE"), theme=try field("POSE_THEME")
        let a=XCUIApplication(bundleIdentifier:"vn.unicom.thi360")
        a.launchArguments=["-uitest-defaults-suite","pose."+run,"-uitest-keychain-service","pose."+run+".kc","-uitest-api-base-url","http://127.0.0.1:24106","-uitest-destination","account","-uitest-locale",loc,"-uitest-theme",theme,"-uitest-reset-preferences","-uitest-reset-session","-UIPreferredContentSizeCategoryName","UICTContentSizeCategoryAccessibilityXXXL"]
        a.launch()
        let name=a.textFields["login.identifierField"], password=a.secureTextFields["login.passwordField"]
        XCTAssertTrue(name.waitForExistence(timeout:30)); name.tap(); name.typeText(user+"\n")
        XCTAssertTrue(password.waitForExistence(timeout:20));password.typeText(pw+"\n")
        func ready(_ el:XCUIElement) -> Bool {
            let end=Date().addingTimeInterval(35)
            repeat {
                let bio=a.buttons["biometric.enable.laterButton"];if bio.exists && bio.isHittable {bio.tap()}
                if el.exists && el.isHittable {return true}
                RunLoop.current.run(until:Date().addingTimeInterval(0.3))
            } while Date()<end
            return false
        }
        let profile=a.staticTexts["account.profile.username"]
        if !profile.waitForExistence(timeout:3) {
            let account=a.buttons["shell.dest.account"]
            if ready(account) {account.tap()} else {
                let alt=a.buttons.matching(NSPredicate(format:"label IN %@",["Tài khoản","Account"])).firstMatch
                if ready(alt) {alt.tap()}
            }
        }
        XCTAssertTrue(profile.waitForExistence(timeout:20));XCTAssertEqual(profile.label,user)
        func tap(_ id:String) {
            let el=a.buttons[id]
            XCTAssertTrue(el.waitForExistence(timeout:20))
            for _ in 0..<7 {if el.isHittable {el.tap();return};a.swipeUp()}
            XCTFail("Cannot tap "+id)
        }
        tap("account.support");tap("support.new")
        let editor=a.textViews["support.editor.text"],keyboard=a.keyboards.firstMatch
        XCTAssertTrue(editor.waitForExistence(timeout:20));editor.tap();XCTAssertTrue(keyboard.waitForExistence(timeout:10))
        let job=FileManager.default.urls(for:.cachesDirectory,in:.userDomainMask)[0].appendingPathComponent("pose-"+run)
        try FileManager.default.createDirectory(at:job,withIntermediateDirectories:false)
        for phase in ["cover","inner"] {
            if phase=="inner" {
                let gate=job.appendingPathComponent("inner-active")
                XCTAssertEqual(XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:NSPredicate { _,_ in FileManager.default.fileExists(atPath:gate.path) },object:nil)],timeout:160),.completed)
                XCTAssertTrue(editor.waitForExistence(timeout:15));if !keyboard.exists {editor.tap()}
            }
            XCTAssertEqual(a.state,.runningForeground);XCTAssertTrue(editor.exists);XCTAssertTrue(keyboard.waitForExistence(timeout:10))
            let record=["run":run,"phase":phase,"editor":"support.editor.text","keyboard":"visible","locale":loc,"theme":theme]
            try JSONEncoder().encode(record).write(to:job.appendingPathComponent(phase+".json"),options:.atomic)
            let ack=job.appendingPathComponent(phase+"-captured")
            XCTAssertEqual(XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:NSPredicate{ _,_ in FileManager.default.fileExists(atPath:ack.path) },object:nil)],timeout:120),.completed)
            XCTAssertEqual(a.state,.runningForeground);XCTAssertTrue(editor.exists);XCTAssertTrue(keyboard.exists)
        }
        a.terminate()
    }
}
