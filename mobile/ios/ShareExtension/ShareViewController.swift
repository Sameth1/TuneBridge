import SwiftUI
import UIKit
import UniformTypeIdentifiers

// "Share → TuneBridge" on iPhone and iPad: finds the music link in what was shared, asks the TuneBridge
// server for the same song on every service, and offers the link to send without leaving the music app.
final class ShareViewController: UIViewController {
    private let model = ShareModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .dark
        let host = UIHostingController(rootView: ShareView(
            model: model,
            close: { [weak self] in self?.extensionContext?.completeRequest(returningItems: nil) },
            share: { [weak self] url, anchor in self?.presentShareSheet(url, from: anchor) }
        ))
        addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.topAnchor.constraint(equalTo: view.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        host.didMove(toParent: self)
        readShared()
    }

    private func presentShareSheet(_ url: URL, from anchor: CGRect) {
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        // iPad shows the sheet as a popover, which needs a place to point at.
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = anchor
        present(sheet, animated: true)
    }

    // Apps share a URL, plain text with a link in it, or both; every attachment is tried until one has a link.
    private func readShared() {
        let providers = extensionContext?.inputItems
            .compactMap { $0 as? NSExtensionItem }
            .flatMap { $0.attachments ?? [] } ?? []
        let candidates = [UTType.url, UTType.plainText].flatMap { type in
            providers.filter { $0.hasItemConformingToTypeIdentifier(type.identifier) }.map { ($0, type) }
        }
        readNext(candidates[...])
    }

    private func readNext(_ candidates: ArraySlice<(NSItemProvider, UTType)>) {
        guard let (provider, type) = candidates.first else {
            model.fail(String(localized: "share.noLink"))
            return
        }
        provider.loadItem(forTypeIdentifier: type.identifier, options: nil) { [weak self] item, _ in
            let text = (item as? URL)?.absoluteString ?? (item as? String)
                ?? (item as? Data).flatMap { String(data: $0, encoding: .utf8) }
            DispatchQueue.main.async {
                if let link = text.flatMap(TuneBridgeAPI.musicLink(in:)) {
                    self?.model.load(link)
                } else {
                    self?.readNext(candidates.dropFirst())
                }
            }
        }
    }
}
