import AppIntents
import SwiftUI
import WidgetKit

// What the four widgets look like. No data fetching here (LifeCityWidgets.swift), so WidgetTests can draw them to pictures.

/// What a widget has to show right now.
enum WidgetContent: Equatable {
    case signedOut
    /// Nothing for today could be fetched.
    case stale
    case ready(WidgetState)
}

// The app's navy theme (src/app/globals.css).
enum Palette {
    static let surface = Color(hex: 0x111B3A)
    static let raised = Color(hex: 0x1C2A57)
    static let line = Color(hex: 0x263764)
    static let ink = Color(hex: 0xE7ECF8)
    static let muted = Color(hex: 0x9FB0D6)
    static let faint = Color(hex: 0x6F80AA)
    static let accent = Color(hex: 0x3B82F6)
    static let accentText = Color(hex: 0x8AB8FF)
    static let good = Color(hex: 0x4ADE80)
    static let coin = Color(hex: 0xFBBF24)
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 0xFF) / 255, green: Double(hex >> 8 & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
}

private final class BundleToken {}

/// One of the app's line icons by its Lucide name (Assets.xcassets, made by mobile/scripts/widget-icons.mjs).
struct Icon: View {
    private static let bundle = Bundle(for: BundleToken.self)
    var name: String
    var size: CGFloat = 16

    static func exists(_ name: String) -> Bool { UIImage(named: name, in: bundle, compatibleWith: nil) != nil }

    var body: some View {
        // The website may know icons this version of the app doesn't have yet.
        Image(Self.exists(name) ? name : "circle-check", bundle: Self.bundle)
            .resizable()
            .renderingMode(.template)
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

// Checking off --------------------------------------------------------------------------------------------------------

struct CheckTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Check off a task"
    static let isDiscoverable = false

    @Parameter(title: "Task") var taskId: String
    @Parameter(title: "Time of day") var slot: String?

    init() {}
    init(_ task: WidgetState.Task) {
        taskId = task.id
        slot = task.slot
    }

    func perform() async throws -> some IntentResult {
        _ = await WidgetStore.complete(taskId: taskId, slot: slot)
        // iOS refreshes the widget that was tapped; this also refreshes the others.
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

/// A round checkbox. iOS flips it the moment it's tapped, before the website has answered.
private struct CheckStyle: ToggleStyle {
    func makeBody(configuration: Configuration) -> some View {
        ZStack {
            Circle().strokeBorder(configuration.isOn ? Palette.good : Palette.faint, lineWidth: 2)
            if configuration.isOn {
                Circle().fill(Palette.good)
                Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Palette.surface)
            }
        }
        .frame(width: 21, height: 21)
        .frame(width: 30, height: 32, alignment: .leading)
        .contentShape(Rectangle())
    }
}

struct TaskRow: View {
    var task: WidgetState.Task
    var compact = false

    // The time of day comes first, so a long title can't push it out of sight.
    private var name: String { task.slotLabel.map { "\($0): \(task.title)" } ?? task.title }

    var body: some View {
        HStack(spacing: 0) {
            Toggle(isOn: false, intent: CheckTaskIntent(task)) { Text("Check off \(name)") }
                .toggleStyle(CheckStyle())
                .accessibilityLabel("Check off \(name)")
            // The small widget has no room for the icon: the name gets two lines instead.
            if !compact { Icon(name: task.icon, size: 15).foregroundStyle(Palette.accentText).padding(.trailing, 7) }
            Text(name).font(.system(size: compact ? 12 : 14, weight: .medium)).lineLimit(compact ? 2 : 1)
            Spacer(minLength: 4)
            if !compact {
                Text("+\(task.coins)").font(.system(size: 12, weight: .semibold)).foregroundStyle(Palette.coin)
                    .accessibilityLabel("\(task.coins) coins")
            }
        }
        .frame(height: 32)
    }
}

struct TaskList: View {
    var tasks: [WidgetState.Task]
    var compact = false

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(tasks.prefix(3).enumerated()), id: \.element.id) { i, task in
                if i > 0 { Palette.line.frame(height: 1) }
                TaskRow(task: task, compact: compact)
            }
        }
    }
}

// Shared pieces -------------------------------------------------------------------------------------------------------

struct Header: View {
    var title: String
    var note: String?

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(.system(size: 15, weight: .bold))
            Spacer(minLength: 4)
            if let note { Text(note).font(.system(size: 12, weight: .medium)).foregroundStyle(Palette.muted) }
        }
        .lineLimit(1)
    }
}

struct Coins: View {
    var text: String

    var body: some View {
        HStack(spacing: 4) {
            Icon(name: "coins", size: 13)
            Text(text).font(.system(size: 12.5, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(Palette.coin)
    }
}

struct Ring<Label: View>: View {
    var fraction: Double
    var size: CGFloat
    var color: Color
    @ViewBuilder var label: Label

    var body: some View {
        ZStack {
            Circle().stroke(Palette.line, lineWidth: 8)
            Circle().trim(from: 0, to: min(max(fraction, 0), 1))
                .stroke(color, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .widgetAccentable()
            VStack(spacing: 0) { label }
        }
        .padding(4)
        .frame(width: size, height: size)
    }
}

/// Signed out, nothing fetched, no tasks: one line and what to do.
struct Message: View {
    var icon: String
    var title: String
    var text: String

    var body: some View {
        VStack(spacing: 5) {
            Icon(name: icon, size: 24).foregroundStyle(Palette.accentText)
            Text(title).font(.system(size: 14, weight: .bold))
            Text(text).font(.system(size: 12)).foregroundStyle(Palette.muted)
        }
        .multilineTextAlignment(.center)
        .minimumScaleFactor(0.85)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// Shows `view` when there's something to show, otherwise why not.
struct WhenReady<Ready: View>: View {
    var content: WidgetContent
    @ViewBuilder var view: (WidgetState) -> Ready

    var body: some View {
        Group {
            switch content {
            case .signedOut: Message(icon: "user-round", title: "Sign in to LifeCity", text: "Open the app once to start.")
            case .stale: Message(icon: "cloud-sun", title: "Couldn't update", text: "Tap to open LifeCity.")
            case .ready(let state): view(state)
            }
        }
        .foregroundStyle(Palette.ink)
    }
}

private extension WidgetState {
    var coinsTodayText: String { coinsToday > 0 ? "+\(coinsToday.formatted()) today" : "0 today" }
    /// Nothing left to do today: all done, or nothing was planned.
    var nothingLeft: Message {
        total > 0
            ? Message(icon: "party-popper", title: "All done today", text: coinsToday > 0 ? "+\(coinsToday.formatted()) coins earned" : "See you tomorrow")
            : Message(icon: "list-checks", title: "Nothing due today", text: "Tap to add a task.")
    }
}

// 1. Tasks due today ---------------------------------------------------------------------------------------------------

struct TasksView: View {
    var content: WidgetContent
    var small: Bool

    var body: some View {
        WhenReady(content: content) { state in
            if state.tasks.isEmpty {
                state.nothingLeft
            } else {
                VStack(spacing: 4) {
                    Header(title: "Today", note: small ? "\(state.total - state.done) left" : "\(state.done) of \(state.total) done")
                    TaskList(tasks: state.tasks, compact: small)
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

// 2. Focus timer -------------------------------------------------------------------------------------------------------
// Opens the app with the timer set. No countdown here: leaving the app for 10 seconds ends a session.

struct FocusView: View {
    var content: WidgetContent
    var small: Bool

    var body: some View {
        WhenReady(content: content) { state in
            if small {
                VStack(spacing: 8) {
                    Ring(fraction: 1, size: 92, color: Palette.accent) {
                        Text("25").font(.system(size: 24, weight: .bold))
                        Text("min").font(.system(size: 11)).foregroundStyle(Palette.muted)
                    }
                    HStack(spacing: 5) {
                        Image(systemName: "play.fill").font(.system(size: 10))
                        Text("Focus").font(.system(size: 13, weight: .semibold))
                    }
                    .foregroundStyle(Palette.accentText)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Focus for 25 minutes")
            } else {
                VStack(alignment: .leading, spacing: 10) {
                    Header(title: "Focus", note: state.focusMinutes > 0 ? "\(state.focusMinutes) min today" : nil)
                    HStack(spacing: 8) {
                        ForEach([15, 25, 45, 60], id: \.self) { minutes in
                            Link(destination: WidgetLink("focus", minutes: minutes).url) {
                                VStack(spacing: 0) {
                                    Text("\(minutes)").font(.system(size: 20, weight: .bold))
                                    Text("min").font(.system(size: 11)).opacity(0.8)
                                }
                                .foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity)
                                .frame(height: 58)
                                .background(minutes == 25 ? Palette.accent : Palette.raised, in: RoundedRectangle(cornerRadius: 14))
                            }
                            .accessibilityLabel("Focus for \(minutes) minutes")
                        }
                    }
                    Coins(text: "1 coin for every minute")
                    Spacer(minLength: 0)
                }
            }
        }
    }
}

// 3. Your city ---------------------------------------------------------------------------------------------------------

struct CityView: View {
    var content: WidgetContent
    var small: Bool
    var hasPicture: Bool

    var body: some View {
        WhenReady(content: content) { state in
            VStack(alignment: .leading, spacing: 0) {
                if !hasPicture {
                    Message(icon: "house", title: "Your city", text: "Open it once in the app to see it here.")
                }
                Spacer(minLength: 0)
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(state.cityName ?? "My city").font(.system(size: 15, weight: .bold)).lineLimit(1)
                        Text("\(state.population.formatted()) \(state.population == 1 ? "person" : "people")")
                            .font(.system(size: 12, weight: .medium)).foregroundStyle(Palette.ink.opacity(0.85))
                    }
                    if !small {
                        Spacer(minLength: 8)
                        Coins(text: state.balance.formatted())
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .shadow(color: .black.opacity(hasPicture ? 0.5 : 0), radius: 3)
        }
    }
}

/// The last picture of the city the app took (src/app/(game)/city/widget-picture.tsx), darker at the bottom for the text.
struct CityBackground: View {
    var picture: UIImage?

    var body: some View {
        ZStack {
            Palette.surface
            if let picture {
                // An overlay, so a picture of any shape fills the widget without stretching it.
                Color.clear.overlay { CityPicture(picture: picture) }.clipped()
                LinearGradient(colors: [.clear, Color(hex: 0x070D20).opacity(0.85)], startPoint: .center, endPoint: .bottom)
            }
        }
    }
}

private struct CityPicture: View {
    var picture: UIImage

    var body: some View {
        // Keeps its own colors when the player tints their home screen.
        if #available(iOS 18.0, *) {
            Image(uiImage: picture).resizable().widgetAccentedRenderingMode(.fullColor).scaledToFill()
        } else {
            Image(uiImage: picture).resizable().scaledToFill()
        }
    }
}

// 4. Today at a glance -------------------------------------------------------------------------------------------------

struct GlanceView: View {
    var content: WidgetContent
    var small: Bool

    private func ring(_ state: WidgetState, _ size: CGFloat) -> some View {
        Ring(fraction: state.total > 0 ? Double(state.done) / Double(state.total) : 0, size: size, color: Palette.good) {
            Text("\(state.done)/\(state.total)").font(.system(size: 21, weight: .bold)).minimumScaleFactor(0.6).lineLimit(1)
            Text("done").font(.system(size: 11)).foregroundStyle(Palette.muted)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(state.done) of \(state.total) tasks done")
    }

    var body: some View {
        WhenReady(content: content) { state in
            if small {
                VStack(spacing: 5) {
                    ring(state, 82)
                    Coins(text: state.coinsTodayText)
                    Text(state.tasks.first.map { "Next: \($0.title)" } ?? (state.total > 0 ? "All done" : "Nothing due"))
                        .font(.system(size: 11.5, weight: .medium)).foregroundStyle(Palette.muted).lineLimit(1)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                HStack(spacing: 16) {
                    VStack(spacing: 10) {
                        ring(state, 88)
                        Coins(text: state.coinsTodayText)
                    }
                    .frame(width: 96)
                    if state.tasks.isEmpty {
                        state.nothingLeft
                    } else {
                        VStack(spacing: 4) {
                            Header(title: "Up next")
                            TaskList(tasks: state.tasks)
                            Spacer(minLength: 0)
                        }
                    }
                }
            }
        }
    }
}
