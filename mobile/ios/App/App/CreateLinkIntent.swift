import AppIntents
import Foundation

// Shortcuts and Siri: turns a song link into a TuneBridge link, for use in people's own automations.
@available(iOS 16.0, *)
struct CreateLinkIntent: AppIntent {
    static var title: LocalizedStringResource = "Create TuneBridge Link"
    static var description = IntentDescription("Turns a song or album link into one that opens in everyone’s music app.")

    @Parameter(title: "Song or album link")
    var link: URL

    func perform() async throws -> some IntentResult & ReturnsValue<URL> {
        let site = "https://tunebridgeapp.com"
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        let encoded = link.absoluteString.addingPercentEncoding(withAllowedCharacters: allowed) ?? ""
        guard let check = URL(string: "\(site)/api/check?url=\(encoded)"), let result = URL(string: "\(site)/s?url=\(encoded)") else {
            throw CreateLinkError.unsupported
        }
        let (_, response) = try await URLSession.shared.data(from: check)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw CreateLinkError.unsupported }
        return .result(value: result)
    }
}

@available(iOS 16.0, *)
enum CreateLinkError: Error, CustomLocalizedStringResourceConvertible {
    case unsupported

    var localizedStringResource: LocalizedStringResource { "This is not a song or album link TuneBridge supports." }
}

@available(iOS 16.0, *)
struct TuneBridgeShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: CreateLinkIntent(),
            phrases: ["Create a \(.applicationName) link"],
            shortTitle: "Create Link",
            systemImageName: "link"
        )
    }
}
