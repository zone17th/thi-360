import XCTest
import XCUIAutomation
import Foundation

final class NativeHingeTests: XCTestCase {
    @MainActor func testOpenAndRestore() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        let label = app.staticTexts["control.foreground"]
        XCTAssertTrue(label.waitForExistence(timeout: 15))
        let hinge = try XCTUnwrap(XCUIDevice.shared.hinge, "Expected a native hinge on this Duo simulator")
        let env = ProcessInfo.processInfo.environment
        let token = try XCTUnwrap(env["HINGE_TOKEN"] ?? env["TEST_RUNNER_HINGE_TOKEN"])
        XCTAssertNotNil(UUID(uuidString: token))
        let dir = URL(fileURLWithPath:NSHomeDirectory()).appendingPathComponent("Library/Caches/hinge-" + token)
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
        for (name,requested) in [("cover",CGFloat.zero),("inner",CGFloat.pi),("restored",CGFloat.zero)] {
            hinge.angle = requested
            XCTAssertEqual(app.state, .runningForeground)
            XCTAssertTrue(label.waitForExistence(timeout: 10))
            let angle = hinge.angle
            let record: [String: Any] = ["requested":Double(requested),"observed":Double(angle),"stage":name,"token":token]
            try JSONSerialization.data(withJSONObject:record).write(to:dir.appendingPathComponent(name+".json"),options:.atomic)
            let ack = dir.appendingPathComponent(name+".captured")
            XCTAssertEqual(XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:NSPredicate { _,_ in FileManager.default.fileExists(atPath:ack.path) },object:nil)],timeout:105), .completed)
            XCTAssertEqual(app.state, .runningForeground)
            XCTAssertTrue(label.exists)
            XCTAssertEqual(hinge.angle,requested,accuracy:0.025)
        }
    }
}
