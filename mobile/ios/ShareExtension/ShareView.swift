import SwiftUI
import UIKit

@MainActor
final class ShareModel: ObservableObject {
    enum State {
        case loading
        case ready(ResolvedSong, URL)
        case failed(String)
    }

    @Published private(set) var state = State.loading
    private(set) var link: String?

    func load(_ link: String) {
        self.link = link
        state = .loading
        Task {
            do {
                let song = try await TuneBridgeAPI.resolve(link)
                guard let url = TuneBridgeAPI.shareURL(for: link) else { throw TuneBridgeError(message: String(localized: "share.noLink")) }
                state = .ready(song, url)
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } catch {
                fail((error as? TuneBridgeError)?.message ?? String(localized: "share.notFound"))
            }
        }
    }

    func fail(_ message: String) { state = .failed(message) }
}

private extension Color {
    static let bridgeBackground = Color(red: 0.051, green: 0.043, blue: 0.071)
    static let bridgeSurface = Color(red: 0.094, green: 0.082, blue: 0.129)
    static let bridgeAccent = Color(red: 0.851, green: 0.710, blue: 1)
    static let bridgeInk = Color(red: 0.106, green: 0.075, blue: 0.137)
}

struct ShareView: View {
    @ObservedObject var model: ShareModel
    let close: () -> Void
    let share: (URL, CGRect) -> Void

    @State private var copied: String?

    var body: some View {
        NavigationView {
            ZStack {
                Color.bridgeBackground.ignoresSafeArea()
                content
            }
            .navigationTitle("TuneBridge")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(action: close) { Text("share.close") }
                }
            }
        }
        .navigationViewStyle(.stack)
        .accentColor(.bridgeAccent)
    }

    @ViewBuilder private var content: some View {
        switch model.state {
        case .loading:
            ProgressView { Text("share.preparing") }
        case .failed(let message):
            VStack(spacing: 20) {
                Text(message).multilineTextAlignment(.center)
                if let link = model.link {
                    Button { model.load(link) } label: { Text("share.retry").bold() }
                }
            }
            .padding(24)
        case .ready(let song, let url):
            ScrollView { ready(song, url).frame(maxWidth: 520).frame(maxWidth: .infinity) }
        }
    }

    private func ready(_ result: ResolvedSong, _ url: URL) -> some View {
        VStack(spacing: 16) {
            AsyncImage(url: result.song.artwork.flatMap(URL.init(string:))) { image in
                image.resizable().scaledToFill()
            } placeholder: {
                Color.bridgeSurface.overlay(Image(systemName: "music.note").font(.largeTitle).foregroundColor(.secondary))
            }
            .frame(width: 180, height: 180)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .accessibilityHidden(true)

            VStack(spacing: 4) {
                Text(result.song.title).font(.title2.bold())
                if let artist = result.song.artist, !artist.isEmpty { Text(artist).foregroundColor(.secondary) }
            }
            .multilineTextAlignment(.center)
            .accessibilityElement(children: .combine)

            // The button's own frame is where the iPad popover points.
            GeometryReader { frame in
                Button { share(url, frame.frame(in: .global)) } label: {
                    Text("share.send").font(.headline).frame(maxWidth: .infinity, maxHeight: .infinity)
                }
                .foregroundColor(.bridgeInk)
                .background(Color.bridgeAccent)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            .frame(height: 52)

            Button { copy(url.absoluteString, id: "bridge") } label: {
                Text(copied == "bridge" ? "share.copied" : "share.copy").font(.headline).frame(maxWidth: .infinity, minHeight: 52)
            }
            .background(Color.bridgeSurface)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))

            let exact = result.platforms.filter { $0.match == "exact" }
            if !exact.isEmpty { platforms(exact) }
        }
        .padding(20)
    }

    private func platforms(_ items: [ResolvedSong.Platform]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("share.single").font(.subheadline).foregroundColor(.secondary)
            VStack(spacing: 0) {
                ForEach(items) { platform in
                    Button { copy(platform.url, id: platform.id) } label: {
                        HStack {
                            Text(platform.name).foregroundColor(.primary)
                            Spacer()
                            Image(systemName: copied == platform.id ? "checkmark" : "doc.on.doc")
                        }
                        .padding(.horizontal, 16)
                        .frame(minHeight: 48)
                        .contentShape(Rectangle())
                    }
                    .accessibilityHint(Text("share.copy"))
                    if platform.id != items.last?.id { Divider().padding(.leading, 16) }
                }
            }
            .background(Color.bridgeSurface)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .padding(.top, 8)
    }

    private func copy(_ text: String, id: String) {
        UIPasteboard.general.string = text
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        copied = id
        UIAccessibility.post(notification: .announcement, argument: String(localized: "share.copied"))
    }
}
