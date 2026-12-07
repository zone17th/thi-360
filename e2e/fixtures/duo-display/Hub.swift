import XCTest

final class HubAction: XCTestCase {
    @MainActor private func press(_ opening: Bool) throws {
        continueAfterFailure = false
        let hub = XCUIApplication(bundleIdentifier: "com.apple.dt.Devices")
        guard hub.state == .runningForeground || hub.state == .runningBackground else { return XCTFail("Device Hub must run in the authorized console") }
        hub.activate()
        func record(_ tag: String) {
            let tree = XCTAttachment(string: hub.debugDescription)
            tree.name = "Device Hub " + tag
            tree.lifetime = .keepAlways
            add(tree)
            let picture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            picture.name = "Dedicated runner desktop " + tag
            picture.lifetime = .keepAlways
            add(picture)
        }
        record("before")
        let name = "UNI3032 Private Inner Display"
        func targets() -> [XCUIElement] {
            hub.windows.allElementsBoundByIndex.filter { w in [w.title,w.label].contains { $0 == name || $0.hasPrefix(name + " – ") || $0.hasPrefix(name + " — ") || $0.hasPrefix(name + " (") } }
        }
        // Prefer the compact device window; otherwise select its named row in the Devices list.
        if targets().isEmpty {
            let devices = hub.outlines.descendants(matching: .staticText).matching(NSPredicate(format:"label == %@ OR value == %@",name,name))
            if devices.count == 1 && devices.firstMatch.isHittable { devices.firstMatch.doubleClick() }
        }
        let found = NSPredicate { _,_ in targets().count == 1 }
        guard XCTWaiter.wait(for:[XCTNSPredicateExpectation(predicate:found,object:hub)], timeout:10) == .completed, let window = targets().first else {
            record("no compact window")
            return XCTFail("Device Hub has no unique compact window named for the allocated Duo; open that device from the Devices list.")
        }
        let all = window.descendants(matching:.button).allElementsBoundByIndex
        func pick(_ terms: Set<String>) -> [XCUIElement] {
            all.filter { el in [el.title, el.label].contains { terms.contains($0.trimmingCharacters(in:.whitespacesAndNewlines).lowercased()) } && !el.frame.isEmpty }
        }
        let openers = pick(["open","open device","fully open","open iphone duo","mở","mở hoàn toàn"])
        let closers = pick(["close","close device","fully close","close iphone duo","đóng"]).filter { $0.identifier != "_XCUI:CloseWindow" }
        let pairs = openers.flatMap { o in closers.compactMap { c -> (XCUIElement,XCUIElement)? in
            let distance=o.frame.midX - c.frame.midX
            return distance>0 && distance<240 && abs(o.frame.midY-c.frame.midY)<5 && c.frame.midY > window.frame.midY ? (o,c) : nil
        }}
        guard pairs.count==1,let pair=pairs.first else { record("no matching hinge"); return XCTFail("Cannot identify the labeled Open and Close bezel controls; no click sent.") }
        let target=opening ? pair.0 : pair.1
        guard target.isEnabled && target.isHittable else { return XCTFail("Selected hinge control is not actionable.") }
        target.click()
    }
    @MainActor func testOpen() throws { try press(true) }
    @MainActor func testClose() throws { try press(false) }
}
