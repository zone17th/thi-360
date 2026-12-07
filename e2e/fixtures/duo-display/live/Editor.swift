import XCTest
import XCUIAutomation
import Foundation

private struct HingeAction: Codable { let phase:String; let angleBefore:Double; let angleAfter:Double; let targetAngle:Double }
private struct HingeProof: Codable { let run:String; let locale:String; let hingeActions:[HingeAction] }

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
        guard #available(iOS 27.1, *) else { return XCTFail("An iOS 27.1 Duo simulator is required") }
        #if !targetEnvironment(simulator)
        return XCTFail("This check is for an enrolled simulator only")
        #endif
        let hinge=try XCTUnwrap(XCUIDevice.shared.hinge,"No native Duo hinge on the destination")
        var actions=[HingeAction]()
        func moveHinge(_ phase:String,_ target:CGFloat) {
            let before=hinge.angle
            XCTAssertTrue(before.isFinite)
            hinge.angle=target
            let moved=XCTNSPredicateExpectation(predicate:NSPredicate { _,_ in abs(hinge.angle-target)<=0.035 },object:nil)
            XCTAssertEqual(XCTWaiter.wait(for:[moved],timeout:20),.completed,"Native hinge angle did not settle: "+phase)
            let after=hinge.angle
            XCTAssertEqual(after,target,accuracy:0.035)
            actions.append(HingeAction(phase:phase,angleBefore:Double(before),angleAfter:Double(after),targetAngle:Double(target)))
        }
        moveHinge("cover",0)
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
        for phase in ["cover","inner","restored"] {
            if phase != "cover" {
                moveHinge(phase,phase=="inner" ? .pi : 0)
                XCTAssertTrue(a.wait(for:.runningForeground,timeout:20));XCTAssertTrue(editor.waitForExistence(timeout:20))
                if !keyboard.waitForExistence(timeout:3) {editor.tap()}
            }
            XCTAssertEqual(a.state,.runningForeground);XCTAssertTrue(editor.exists);XCTAssertTrue(keyboard.waitForExistence(timeout:10))
            let record=["run":run,"phase":phase,"editor":"support.editor.text","keyboard":"visible","locale":loc,"theme":theme]
            try JSONEncoder().encode(record).write(to:job.appendingPathComponent(phase+".json"),options:.atomic)
            let ack=job.appendingPathComponent(phase+"-captured")
            XCTAssertEqual(XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:NSPredicate{ _,_ in FileManager.default.fileExists(atPath:ack.path) },object:nil)],timeout:120),.completed)
            XCTAssertEqual(a.state,.runningForeground);XCTAssertTrue(editor.exists);XCTAssertTrue(keyboard.exists)
        }
        let proof=try JSONEncoder().encode(HingeProof(run:run,locale:loc,hingeActions:actions))
        let attachment=XCTAttachment(data:proof,uniformTypeIdentifier:"public.json")
        attachment.name="native-hinge-transitions";attachment.lifetime = .keepAlways;add(attachment)
        try proof.write(to:job.appendingPathComponent("hinge-actions.json"),options:.atomic)
        a.terminate()
    }
}
