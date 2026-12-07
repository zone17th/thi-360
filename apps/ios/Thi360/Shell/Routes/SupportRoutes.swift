import Foundation
import SwiftUI

enum SupportScreen: Hashable, Sendable {
    case list
    case compose(SupportSource?, UUID?)
    case detail(UUID)

    var logicalName: String {
        switch self { case .list: "account/support"; case .compose: "account/support/new"; case .detail: "account/support/detail" }
    }
}

struct SupportServices {
    let owner: String
    let store: AccountScopedStore
    let gateway: SupportGateway
    let outbox: SupportOutbox

    init(owner: String, store: AccountScopedStore, client: MobileAPIClient) {
        self.owner = owner
        self.store = store
        let gateway = SupportGateway(client: client.makeSupportClient(account: owner))
        self.gateway = gateway
        outbox = SupportOutbox(owner: owner, storage: AccountSupportStorage(store: store), service: gateway)
    }
}

enum SupportStrings {
    static func text(_ key: String, _ locale: AppLocale) -> String {
        AppStrings.text(key, table: "Support", locale: locale)
    }
}

struct SupportRouteView: View {
    let screen: SupportScreen
    @Bindable var router: AppRouter
    let locale: AppLocale
    @Environment(\.sessionStore) private var session
    @Environment(\.scenePhase) private var scene
    @State private var services: SupportServices?
    @State private var checked = false

    var body: some View {
        Group {
            if let session, session.state == .active, scene == .active, let services,
               services.owner == session.currentAccountId {
                Group {
                    switch screen {
                    case .list:
                        SupportInbox(gateway: services.gateway, locale: locale, open: router.openSupport)
                    case let .compose(source, parent):
                        SupportEditor(services: services, target: .newTicket(source: source, related: parent), source: source, related: parent,
                                      locale: locale, onRecorded: { router.openSupport(.detail($0.ticketID)) })
                    case let .detail(id):
                        SupportConversation(id: id, services: services, locale: locale, open: router.openSupport)
                    }
                }.id(services.owner)
            } else if !checked && scene == .active && session?.state == .active {
                ProgressView()
            } else {
                VStack(alignment: .leading, spacing: 12) {
                    Text(SupportStrings.text("support.contact", locale)).font(.headline)
                    let c = AppEnvironment.current.supportContact
                    if c.isEmpty { Text(c.pendingMessage(locale: locale)) }
                    else { ForEach([c.email,c.phone,c.hours].filter { !$0.isEmpty }, id: \.self) { Text(verbatim: $0) } }
                }.padding().accessibilityElement(children:.contain).accessibilityIdentifier("support.contact")
            }
        }
        .navigationTitle(SupportStrings.text("support.title", locale))
        .task(id: [session?.currentAccountId ?? "", session?.state == .active ? "active" : "closed", scene == .active ? "visible" : "hidden"]) {
            services = nil
            checked = false
            guard scene == .active, let session, let candidate = session.currentSupportServices() else { checked = true; return }
            repeat {
                let allowed = (try? await candidate.gateway.intakeAllowed()) == true
                guard !Task.isCancelled, session.state == .active, session.currentAccountId == candidate.owner else { return }
                services = allowed ? candidate : nil
                checked = true
                do { try await Task.sleep(for: .seconds(15)) } catch { return }
            } while !Task.isCancelled
        }
    }
}
