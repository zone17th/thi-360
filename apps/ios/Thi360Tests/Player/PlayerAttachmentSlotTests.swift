import Foundation
import SwiftUI
import XCTest
@testable import Thi360

#if DEBUG
private struct ChildScrollMarker: UIViewRepresentable {
    let mounted: (UIView) -> Void

    func makeUIView(context: Context) -> UIView {
        let view = UIView()
        view.isUserInteractionEnabled = false
        mounted(view)
        return view
    }

    func updateUIView(_ view: UIView, context: Context) {}

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UIView, context: Context) -> CGSize? {
        proposal.replacingUnspecifiedDimensions()
    }
}

@MainActor
private func accessibilityLayoutReport(in root: UIView, window: UIWindow) -> String {
    let ids: Set<String> = ["player.layout.compact", "player.layout.duoOpen", "player.layout.iPad"]
    let elements = QuestionViewTestHelper.findAccessibilityElements(in: root)
    var exposed = Set<String>()
    let attributed: Set<String> = Set(elements.compactMap { element in
        guard let id = (element as? UIAccessibilityIdentification)?.accessibilityIdentifier,
              ids.contains(id) else { return nil }
        exposed.insert(id)
        var container: NSObject? = element
        var seen = Set<ObjectIdentifier>()
        while let current = container, seen.insert(ObjectIdentifier(current)).inserted {
            if let view = current as? UIView {
                return view.window === window && view.isDescendant(of: root) ? id : nil
            }
            container = (current as? UIAccessibilityElement)?.accessibilityContainer as? NSObject
        }
        return nil
    })
    return "objects=\(elements.count) axIDs=\(exposed.sorted()) axOwned=\(attributed.sorted())"
}

@MainActor
private func visibleInHost(_ view: UIView, root: UIView, window: UIWindow) -> Bool {
    guard window.rootViewController?.view === root, root.window === window,
          view.window === window, view.isDescendant(of: root), !view.bounds.isEmpty else { return false }
    var rectangle = view.convert(view.bounds, to: window)
    var ancestor: UIView? = view
    while let current = ancestor {
        if current.isHidden || current.alpha <= 0.01 { return false }
        if current.clipsToBounds { rectangle = rectangle.intersection(current.convert(current.bounds, to: window)) }
        if current === window { return !rectangle.intersection(window.bounds).isEmpty }
        ancestor = current.superview
    }
    return false
}

@MainActor
private func renderedPlayerLayouts(in root: UIView, window: UIWindow) -> Set<String> {
    let witnesses = RecoveryViewTestHelper.findViews(ofType: PlayerLayoutWitnessView.self, in: root)
    return Set(witnesses.filter { visibleInHost($0, root: root, window: window) }.map(\.branchID))
}

#endif
@MainActor
private final class SpyAttachmentHost: PlayerAttachmentHost {
    private(set) var receivedContexts: [PlayerAttachmentContext] = []

    func attachmentsView(for context: PlayerAttachmentContext) -> AnyView {
        receivedContexts.append(context)
        return AnyView(
            Text("Attachments:\(context.item.itemId ?? ""):\(context.childItems.count)")
                .playerProbe("spy.attachments.\(context.item.itemId ?? "")", label: "attachments")
        )
    }

    func onBeforeClose(_ target: CloseTarget) {}
}

@MainActor
final class PlayerAttachmentSlotTests: XCTestCase {
    func testQuestionSetEmptyParentWithChildAudioAndPdfAcrossCompactPadAndDuoOpen() throws {
        // Plan A6 mutation: build a QUESTION_SET on attempt-50 with empty parent attachments, child PDF, and child audio/* to verify R-127/R-132/ĐT 512/ĐT 727 and D-9 hosting.
        let (attempt, bodies) = try decodeQuestionSetWithChildAttachments()
        let part = try XCTUnwrap(attempt.parts?.first)
        let items = part.items ?? []
        let parentItem = try XCTUnwrap(items.first(where: { $0.questionType == .QUESTION_SET }))
        let parentId = try XCTUnwrap(parentItem.itemId)
        let children = items.filter { $0.parentItemId == parentId }
        XCTAssertGreaterThanOrEqual(children.count, 2)
        let firstChildId = try XCTUnwrap(children[0].itemId)

        XCTAssertTrue(PlayerAttachmentContext.hasQuestionSetAttachments(parent: parentItem, children: children))

        var state = EngineState.initial(isOnline: true)
        state.load = .loaded(value: (), stale: false)
        state.attempt = attempt
        state.session = .editing(sessionId: "sess-att")
        state.position = Position(partId: part.partId ?? "", itemId: firstChildId)
        state.clock = Countdown(target: .attempt, remaining: .seconds(1200))

        let configs: [(name: String, size: CGSize, sizeClass: UIUserInterfaceSizeClass, idiom: UIUserInterfaceIdiom)] = [
            ("compact", CGSize(width: 390, height: 844), .compact, .phone),
            ("iPadRegular", CGSize(width: 1180, height: 820), .regular, .pad),
            ("phoneDuoOpen", CGSize(width: 951, height: 669), .regular, .phone)
        ]

        for cfg in configs {
            let spy = SpyAttachmentHost()
            let (win, vc) = PlayerViewTestHost.host(
                PlayerView(
                    attemptId: attempt.attemptId,
                    engineState: state,
                    localUI: PlayerLocalUI(),
                    bodies: bodies,
                    locale: .vi,
                    idiomOverride: cfg.idiom
                ),
                size: cfg.size,
                sizeClass: cfg.sizeClass,
                attachmentHost: spy,
                settleSeconds: 0.1
            )
            defer { win.isHidden = true }

            let contextsForParent = spy.receivedContexts.filter { $0.item.itemId == parentId }
            let contextsForChildren = spy.receivedContexts.filter { ctx in
                children.contains { $0.itemId == ctx.item.itemId }
            }
            XCTAssertFalse(
                contextsForParent.isEmpty,
                "\(cfg.name): attachmentHost must be called on QUESTION_SET parent when child carries audio/*"
            )
            XCTAssertEqual(
                contextsForParent.first?.childItems.count,
                children.count,
                "\(cfg.name): PlayerAttachmentContext must forward all childItems for audio hoisting/dedup"
            )
            XCTAssertEqual(
                contextsForParent.first?.canInteract,
                true,
                "\(cfg.name): editable set must allow attachment interaction"
            )
            XCTAssertEqual(
                contextsForParent.first?.isLocked,
                false,
                "\(cfg.name): editable set must not be locked"
            )
            XCTAssertTrue(
                contextsForChildren.isEmpty,
                "\(cfg.name): individual child cards must NEVER invoke attachmentsView (got \(contextsForChildren.count))"
            )

            if cfg.name == "phoneDuoOpen" {
                XCTAssertNotNil(PlayerViewTestHost.findNode(id: "player.duo.leftPane", in: vc.view, window: win))
                XCTAssertNotNil(PlayerViewTestHost.findNode(id: "player.duo.passagePane", in: vc.view, window: win))
                XCTAssertNotNil(PlayerViewTestHost.findNode(id: "player.duo.rightPane", in: vc.view, window: win))
            }
        }

        for child in children {
            if let cid = child.itemId {
                state.answers[cid] = LocalAnswer(value: nil, seq: 1, flagged: false, sync: .locked)
            }
        }
        let lockedSpy = SpyAttachmentHost()
        let (lockedWin, _) = PlayerViewTestHost.host(
            PlayerView(
                attemptId: attempt.attemptId,
                engineState: state,
                localUI: PlayerLocalUI(),
                bodies: bodies,
                locale: .vi,
                idiomOverride: .phone
            ),
            size: CGSize(width: 951, height: 669),
            sizeClass: .regular,
            attachmentHost: lockedSpy,
            settleSeconds: 0.1
        )
        defer { lockedWin.isHidden = true }

        let lockedCtx = try XCTUnwrap(lockedSpy.receivedContexts.first(where: { $0.item.itemId == parentId }))
        XCTAssertFalse(lockedCtx.canInteract, "DuoPassagePane must disable attachment interaction when all child items are .locked")
        XCTAssertTrue(lockedCtx.isLocked, "DuoPassagePane must propagate item-level .locked state")
    }

    func testLivePlayerAttachmentHostAndAttemptRoutesWireAudioPdfAndCleanup() async throws {
        // Plan A6 mutation: position certified attempt-50.json on its QUESTION_SET carrying listening-part-1.mp3 and append a parent PDF to verify live AttemptRoutes -> LivePlayerAttachmentHost -> AttachmentsView + AttemptAudioPlayerView rendering and release cleanup.
        let pdfAssetId = "00000000-0000-7000-8000-00000000b001"
        let attemptId = "att-live-audio-\(UUID().uuidString.lowercased())"
        let harness = try PlayerTestHarness(
            attemptId: attemptId,
            useRichTextAttempt50: true,
            autoStart: false,
            mutateInitialState: { json in
                guard var parts = json["parts"] as? [[String: Any]], !parts.isEmpty,
                      var items = parts[0]["items"] as? [[String: Any]],
                      let parentIdx = items.firstIndex(where: { ($0["questionType"] as? String) == "QUESTION_SET" }),
                      let parentId = items[parentIdx]["itemId"] as? String,
                      let firstChildId = items.first(where: { ($0["parentItemId"] as? String) == parentId })?["itemId"] as? String,
                      let partId = parts[0]["partId"] as? String
                else {
                    return
                }
                var parentAttachments = (items[parentIdx]["attachments"] as? [[String: Any]]) ?? []
                parentAttachments.append([
                    "assetId": pdfAssetId,
                    "fileName": "reading-sheet.pdf",
                    "mime": "application/pdf",
                    "url": "/api/v1/me/attempts/\(attemptId)/assets/\(pdfAssetId)"
                ])
                items[parentIdx]["attachments"] = parentAttachments
                parts[0]["items"] = items
                json["parts"] = parts
                json["lastPosition"] = ["partId": partId, "itemId": firstChildId]
            }
        )
        defer {
            PlayerRuntime.shared.release(attemptId: attemptId)
            harness.dispose()
        }

        let tokenStore = InMemoryTokenStore(
            initialTokens: SessionTokens(
                accessToken: "player-live-audio-token",
                refreshToken: "player-live-audio-refresh",
                accessExpiresIn: 300,
                refreshExpiresIn: 604_800,
                mustChangePassword: false,
                username: "student.audio",
                accountId: harness.accountId
            )
        )
        let apiClient = MobileAPIClient(
            serverURL: URL(string: "https://api.thi360.test")!,
            tokenStore: tokenStore,
            transport: harness.server.transport,
            localeProvider: { .vi }
        )
        let sessionStore = SessionStore(
            tokenStore: tokenStore,
            apiClient: apiClient,
            storeProvider: harness.storeProvider,
            initialStateOverride: .active,
            skipsLaunchValidation: true
        )

        let suite = "vn.unicom.thi360.tests.liveattach.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }
        let preferences = AppPreferences(userDefaults: defaults)
        let router = AppRouter(initialDestination: .myExams)
        router.openAttempt(attemptId: attemptId)

        let engine = PlayerRuntime.shared.engine(
            for: attemptId,
            sessionStore: sessionStore,
            connectivity: harness.connectivity
        )
        let assets = try XCTUnwrap(
            PlayerRuntime.shared.assetSource(
                for: attemptId,
                sessionStore: sessionStore,
                localeProvider: { .vi }
            )
        )
        let liveHost = try XCTUnwrap(
            PlayerRuntime.shared.attachmentHost(
                for: attemptId,
                engine: engine,
                sessionStore: sessionStore,
                assets: assets
            )
        )

        for _ in 0..<60 {
            if engine.state.attempt != nil, case .editing = engine.state.session {
                break
            }
            try? await Task.sleep(for: .milliseconds(25))
        }
        await engine.waitForIdleForTesting()

        let parentItem = try XCTUnwrap(
            engine.state.attempt?.parts?.first?.items?.first(where: { $0.questionType == .QUESTION_SET })
        )
        let audioAssetId = try XCTUnwrap(
            parentItem.attachments?.first(where: { ($0.mime ?? "").lowercased().hasPrefix("audio/") })?.assetId
        )

#if DEBUG
        let parentId = try XCTUnwrap(parentItem.itemId)
        let items = try XCTUnwrap(engine.state.attempt?.parts?.first?.items)
        let childId = try XCTUnwrap(items.first(where: { $0.parentItemId == parentId })?.itemId)
        XCTAssertEqual(engine.state.position?.itemId, childId)

#endif
        let layouts: [(name: String, size: CGSize, sizeClass: UIUserInterfaceSizeClass)] = [
            ("compact", CGSize(width: 390, height: 844), .compact),
            ("duoOpen", CGSize(width: 951, height: 669), .regular)
        ]
        for layout in layouts {
#if DEBUG
            weak var marker: UIView?
            var requests: Set<RestoredChildInspection.Request> = []
            let inspection = RestoredChildInspection(
                childId: childId,
                marker: AnyView(ChildScrollMarker { marker = $0 }),
                didRequest: { requests.insert($0) }
            )
#endif
            let routeView = AttemptRoutes.attempt(
                attemptId: attemptId,
                destination: .myExams,
                router: router,
                preferences: preferences
            )
            .environment(\.sessionStore, sessionStore)
            .environment(\.connectivityMonitor, harness.connectivity)
#if DEBUG
            .environment(\.observePlayerLayout, true)
            .environment(\.restoredChildInspection, layout.sizeClass == .compact ? inspection : nil)
#endif

#if DEBUG
            let (win, vc) = PlayerViewTestHost.host(
                routeView,
                size: layout.size,
                sizeClass: layout.sizeClass,
                settleSeconds: layout.sizeClass == .compact ? 0 : 0.3
            )
#else
            let (win, vc) = PlayerViewTestHost.host(
                routeView,
                size: layout.size,
                sizeClass: layout.sizeClass,
                settleSeconds: 0.3
            )
#endif
            defer { win.isHidden = true }

#if DEBUG
            let expected = "player.layout.\(layout.name)"
            let ids = ["attachments.container", "attachments.label", "audio.player.\(audioAssetId)",
                       "attachments.file.\(pdfAssetId)"]
            let clock = ContinuousClock()
            let deadline = clock.now.advanced(by: .seconds(10))
            var trace: [String] = []
            var previous: String?
            func record(_ sample: String) {
                let witnesses = RecoveryViewTestHelper.findViews(ofType: PlayerLayoutWitnessView.self, in: vc.view)
                let scene = win.windowScene.map { String(describing: $0.activationState) } ?? "none"
                let host = "rootOwned=\(win.rootViewController === vc && vc.view.window === win) hidden=\(win.isHidden) key=\(win.isKeyWindow) scene=\(scene) mounted=\(witnesses.map(\.branchID).sorted())"
                let state = "\(sample) \(host)"
                if state != previous {
                    trace.append("\(state) \(accessibilityLayoutReport(in: vc.view, window: win))")
                    previous = state
                }
            }
            var matchedLayout = false
            var atChild = false
            repeat {
                win.layoutIfNeeded()
                let actual = renderedPlayerLayouts(in: vc.view, window: win)
                matchedLayout = actual == [expected]
                if matchedLayout {
                    if actual == ["player.layout.duoOpen"] {
                        record("layout=\(actual.sorted())")
                        break
                    }
                    var ancestor = marker?.superview
                    while ancestor != nil && !(ancestor is UIScrollView) { ancestor = ancestor?.superview }
                    var distance: CGFloat?
                    if let marker, marker.window === win, visibleInHost(marker, root: vc.view, window: win),
                       let scroll = ancestor as? UIScrollView, !scroll.bounds.isEmpty {
                        let childTop = marker.convert(marker.bounds, to: scroll).minY
                        distance = childTop - scroll.bounds.minY - scroll.adjustedContentInset.top
                    }
                    atChild = requests == [.queued, .retry] &&
                        distance.map { abs($0) <= 1 / win.traitCollection.displayScale } == true
                    let present = ids.map { PlayerViewTestHost.findNode(id: $0, in: vc.view, window: win) != nil }
                    let sample = "layout=\(actual.sorted()) requests=\(requests.map(\.rawValue).sorted()) childTopDelta=\(String(describing: distance)) nodes=\(present)"
                    record(sample)
                    if atChild {
                        XCTAssertTrue(present.allSatisfy { $0 }, "Missing live attachments at the saved child: \(sample)")
                        break
                    }
                } else {
                    let sample = "expected=\(expected) layout=\(actual.sorted())"
                    record(sample)
                    if !actual.isEmpty { break }
                }
                try await Task.sleep(for: .milliseconds(16))
            } while clock.now < deadline
            let attachment = XCTAttachment(string: trace.joined(separator: "\n"))
            attachment.name = "\(expected) in \(ObjectIdentifier(win)), saved child \(childId): layout, requests, top offset, container/label/audio/pdf"
            attachment.lifetime = .keepAlways
            add(attachment)
            let finalLayouts = renderedPlayerLayouts(in: vc.view, window: win)
            guard finalLayouts == [expected], matchedLayout else {
                XCTFail("Expected \(expected) in hosted window, observed \(finalLayouts.sorted()); last sample: \(trace.last ?? "none")")
                continue
            }
            if finalLayouts == ["player.layout.compact"] {
                XCTAssertTrue(atChild, "Saved child did not reach the requested top anchor: \(trace.last ?? "no samples")")
            }

#endif
            XCTAssertNotNil(
                PlayerViewTestHost.findNode(id: "attachments.container", in: vc.view, window: win),
                "\(layout.name): live AttemptRoutes must render IOS-AUDIO AttachmentsView container"
            )
            XCTAssertNotNil(
                PlayerViewTestHost.findNode(id: "attachments.label", in: vc.view, window: win),
                "\(layout.name): live AttemptRoutes must render AttachmentsView section label"
            )
            XCTAssertNotNil(
                PlayerViewTestHost.findNode(id: "audio.player.\(audioAssetId)", in: vc.view, window: win),
                "\(layout.name): live AttemptRoutes must render AttemptAudioPlayerView for listening-part-1.mp3"
            )
            XCTAssertNotNil(
                PlayerViewTestHost.findNode(id: "attachments.file.\(pdfAssetId)", in: vc.view, window: win),
                "\(layout.name): live AttemptRoutes must render PDF attachment row"
            )
        }

        XCTAssertGreaterThan(liveHost.activeOpenerCount, 0)
        XCTAssertGreaterThan(liveHost.activeControllerCount, 0)

        liveHost.onBeforeClose(.attempt)
        PlayerRuntime.shared.release(attemptId: attemptId)
        XCTAssertEqual(liveHost.activeOpenerCount, 0)
        XCTAssertEqual(liveHost.activeControllerCount, 0)
    }

    private func decodeQuestionSetWithChildAttachments() throws -> (
        Components.Schemas.AttemptStateResponse,
        [ItemID: AttemptQuestionBodyValue]
    ) {
        let rawData = try ContractFixtureLoader.loadData(relativePath: "rich-text/attempt-50.json")
        var json = try XCTUnwrap(JSONSerialization.jsonObject(with: rawData) as? [String: Any])
        var parts = try XCTUnwrap(json["parts"] as? [[String: Any]])
        var items = try XCTUnwrap(parts[0]["items"] as? [[String: Any]])
        let parentIdx = try XCTUnwrap(items.firstIndex(where: { ($0["questionType"] as? String) == "QUESTION_SET" }))
        let parentId = try XCTUnwrap(items[parentIdx]["itemId"] as? String)
        items[parentIdx]["attachments"] = []

        var childIndices: [Int] = []
        for idx in items.indices where (items[idx]["parentItemId"] as? String) == parentId {
            childIndices.append(idx)
        }
        XCTAssertGreaterThanOrEqual(childIndices.count, 2)
        items[childIndices[0]]["attachments"] = [
            [
                "assetId": "00000000-0000-7000-8000-00000000a001",
                "filename": "child-doc.pdf",
                "mime": "application/pdf",
                "sizeBytes": 12000
            ]
        ]
        items[childIndices[1]]["attachments"] = [
            [
                "assetId": "00000000-0000-7000-8000-00000000a002",
                "filename": "child-track.mp3",
                "mime": "audio/mpeg",
                "sizeBytes": 48000
            ]
        ]
        let subset = [items[parentIdx]] + childIndices.map { items[$0] }
        parts[0]["items"] = subset
        json["parts"] = parts
        let mutatedData = try JSONSerialization.data(withJSONObject: json)
        let decoded = try MobileAPIClient.makeJSONDecoder().decode(
            Components.Schemas.AttemptStateResponse.self,
            from: mutatedData
        )
        let bodies = QuestionItemMapper.extractBodies(fromAttemptStateData: mutatedData)
        return (decoded, bodies)
    }
}
