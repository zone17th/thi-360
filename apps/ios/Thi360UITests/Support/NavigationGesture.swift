import XCTest

extension XCUIApplication {
    func swipeBackFromScreenEdge() {
        let window = windows.firstMatch
        let edge = window.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5))
        // A percentage of an iPad window can start inside the sidebar instead of the system edge.
        let start = edge.withOffset(CGVector(dx: 2, dy: 0))
        let end = window.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5))
        start.press(forDuration: 0.05, thenDragTo: end)
    }
}
