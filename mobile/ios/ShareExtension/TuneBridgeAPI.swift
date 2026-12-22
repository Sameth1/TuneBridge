import Foundation

// The part of the server's answer the extension shows (see /api/resolve in server.js).
struct ResolvedSong: Decodable {
    struct Song: Decodable {
        let title: String
        let artist: String?
        let artwork: String?
    }

    struct Platform: Decodable, Identifiable {
        let id: String
        let name: String
        let url: String
        let match: String?
    }

    let song: Song
    let platforms: [Platform]
}

struct TuneBridgeError: Error {
    let message: String
}

enum TuneBridgeAPI {
    static let site = Bundle.main.object(forInfoDictionaryKey: "TuneBridgeURL") as? String ?? "https://tunebridgeapp.com"

    static func musicLink(in text: String) -> String? {
        text.range(of: #"https?://[^\s<>"]+"#, options: .regularExpression).map { String(text[$0]) }
    }

    // URLComponents leaves "&" and "+" inside a query value alone in some cases, so the link is encoded strictly.
    private static func encoded(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }

    static func shareURL(for link: String) -> URL? {
        URL(string: "\(site)/s?url=\(encoded(link))")
    }

    static func resolve(_ link: String) async throws -> ResolvedSong {
        let country = (Locale.current.regionCode ?? "us").lowercased()
        guard let url = URL(string: "\(site)/api/resolve?url=\(encoded(link))&country=\(country)") else {
            throw TuneBridgeError(message: String(localized: "share.noLink"))
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 40))
        } catch {
            throw TuneBridgeError(message: String(localized: "share.offline"))
        }
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let song = try? JSONDecoder().decode(ResolvedSong.self, from: data) else {
            throw TuneBridgeError(message: String(localized: "share.notFound"))
        }
        return song
    }
}
