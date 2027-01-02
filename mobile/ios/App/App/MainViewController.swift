import Capacitor
import UIKit

/// The app's one screen: the website, plus our own plugin and opening the page a widget points to.
final class MainViewController: CAPBridgeViewController {
    private let startLink: WidgetLink?
    private var loading: NSKeyValueObservation?

    /// `startLink`: the widget that launched the app, if one did.
    init(startLink: WidgetLink?) {
        self.startLink = startLink
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("created in SceneDelegate") }

    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        // Capacitor wants the start page to exist as a file too: mobile/www has one for each of WidgetLink.pages.
        if let startLink { descriptor.appStartPath = "/\(startLink.page)" }
        return descriptor
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(LifeCityWidgetsPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // The start path can't carry ?minutes=, so that page is opened once more with it. 25 is the timer's own default.
        if let startLink, let minutes = startLink.minutes, minutes != 25 { open(startLink) }
    }

    func open(_ link: WidgetLink) {
        guard let webView, let url = URL(string: link.path, relativeTo: WidgetStore.site) else { return }
        // Not on top of a page that's still loading: Capacitor takes the interrupted load for a failure and shows the offline page.
        loading = webView.observe(\.isLoading, options: [.initial, .new]) { [weak self] webView, _ in
            guard !webView.isLoading else { return }
            DispatchQueue.main.async {
                guard let self, self.loading != nil else { return }
                self.loading = nil
                webView.load(URLRequest(url: url))
            }
        }
    }
}
