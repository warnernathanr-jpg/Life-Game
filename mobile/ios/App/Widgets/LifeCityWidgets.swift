import SwiftUI
import WidgetKit

// The four home screen widgets. They fetch their own data with the key the app left in the shared folder (WidgetStore).

struct Entry: TimelineEntry {
    var date: Date
    var content: WidgetContent
    var picture: UIImage?
}

extension WidgetState {
    /// Shown in the widget gallery.
    static let sample = WidgetState(
        today: "", tasks: [
            .init(id: "1", title: "Drink a glass of water", icon: "glass-water", coins: 10),
            .init(id: "2", title: "10-minute walk", icon: "footprints", coins: 10),
            .init(id: "3", title: "Read 10 pages", icon: "book-open", coins: 25),
        ],
        done: 2, total: 5, coinsToday: 45, balance: 1250, focusMinutes: 40, cityName: nil, population: 120)
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, content: .ready(.sample)) }

    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        let content = WidgetStore.state.map { WidgetContent.ready($0) } ?? (context.isPreview ? .ready(.sample) : .signedOut)
        completion(Entry(date: .now, content: content, picture: picture))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        Task {
            let content: WidgetContent
            switch await WidgetStore.refresh() {
            case .signedOut: content = .signedOut
            case .fresh(let state): content = .ready(state)
            case .failed: content = WidgetStore.state.flatMap { $0.today == Self.today ? .ready($0) : nil } ?? .stale
            }
            // Again in half an hour, or just after midnight when a new day's tasks start.
            let midnight = Calendar.current.startOfDay(for: .now).addingTimeInterval(24 * 3600 + 60)
            let next = min(Date.now.addingTimeInterval(30 * 60), midnight)
            completion(Timeline(entries: [Entry(date: .now, content: content, picture: picture)], policy: .after(next)))
        }
    }

    private var picture: UIImage? { WidgetStore.cityPicture.flatMap { UIImage(data: $0) } }

    private static var today: String {
        let day = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: .now)
        return String(format: "%04d-%02d-%02d", day.year ?? 0, day.month ?? 0, day.day ?? 0)
    }
}

/// Passes the widget's size on to its view.
private struct Sized<Content: View>: View {
    @Environment(\.widgetFamily) private var family
    @ViewBuilder var content: (_ small: Bool) -> Content

    var body: some View { content(family == .systemSmall) }
}

private extension WidgetConfiguration {
    func describe(_ name: LocalizedStringKey, _ text: LocalizedStringKey) -> some WidgetConfiguration {
        configurationDisplayName(name).description(text).supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct TasksWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "tasks", provider: Provider()) { entry in
            Sized { TasksView(content: entry.content, small: $0) }
                .containerBackground(Palette.surface, for: .widget)
                .widgetURL(WidgetLink("tasks").url)
        }
        .describe("Tasks due today", "Check tasks off right from your home screen.")
    }
}

struct FocusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "focus", provider: Provider()) { entry in
            Sized { FocusView(content: entry.content, small: $0) }
                .containerBackground(Palette.surface, for: .widget)
                .widgetURL(WidgetLink("focus", minutes: 25).url)
        }
        .describe("Focus timer", "Open the timer, ready to start.")
    }
}

struct CityWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "city", provider: Provider()) { entry in
            Sized { CityView(content: entry.content, small: $0, hasPicture: entry.picture != nil) }
                .containerBackground(for: .widget) { CityBackground(picture: entry.picture) }
                .widgetURL(WidgetLink("city").url)
        }
        .describe("My city", "Your city, as you last left it.")
        .containerBackgroundRemovable(false)
    }
}

struct GlanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "glance", provider: Provider()) { entry in
            Sized { GlanceView(content: entry.content, small: $0) }
                .containerBackground(Palette.surface, for: .widget)
                .widgetURL(WidgetLink("tasks").url)
        }
        .describe("Today at a glance", "Tasks done, coins earned and what's next.")
    }
}

@main
struct LifeCityWidgets: WidgetBundle {
    var body: some Widget {
        TasksWidget()
        FocusWidget()
        CityWidget()
        GlanceWidget()
    }
}
