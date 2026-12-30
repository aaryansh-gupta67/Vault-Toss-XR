import AppKit
import CoreText
import Foundation
import SwiftUI

// MARK: - Brand Font Registration

private func registerBundledInterFonts() {
    guard let fontsURL = Bundle.main.resourceURL?.appendingPathComponent("Fonts") else { return }
    let fileManager = FileManager.default
    guard let urls = try? fileManager.contentsOfDirectory(
        at: fontsURL,
        includingPropertiesForKeys: nil
    ) else { return }

    for url in urls where url.pathExtension.lowercased() == "ttf" {
        CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
    }
}

private func interFont(size: CGFloat, weight: Font.Weight = .regular) -> Font {
    let fontName: String
    switch weight {
    case .bold: fontName = "Inter-Bold"
    case .semibold: fontName = "Inter-SemiBold"
    case .medium: fontName = "Inter-Medium"
    default: fontName = "Inter-Regular"
    }
    if NSFont(name: fontName, size: size) != nil {
        return .custom(fontName, size: size)
    }
    if NSFont(name: "Inter", size: size) != nil {
        return .custom("Inter", size: size)
    }
    return .system(size: size, weight: weight)
}

// MARK: - Installer State Machine

final class InstallerViewModel: ObservableObject {
    static let targetAppPath = "/Applications/Vault Toss.app"

    @Published var statusText: String
    @Published var footerNote: String = ""
    @Published var progress: Double = 0.0
    @Published var isIndeterminate: Bool = true
    @Published var isFinished: Bool = false
    @Published var isError: Bool = false

    let isUninstall: Bool

    init(isUninstall: Bool) {
        self.isUninstall = isUninstall
        self.statusText = isUninstall ? "Uninstalling Vault Toss..." : "Installing files..."
    }

    func start() {
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            if self.isUninstall {
                self.performUninstall()
            } else {
                self.performInstall()
            }
        }
    }

    private func setProgress(_ value: Double, indeterminate: Bool = false) {
        let clamped = min(max(value, 0.0), 1.0)
        DispatchQueue.main.async {
            self.isIndeterminate = indeterminate
            withAnimation(.easeOut(duration: 0.18)) {
                self.progress = clamped
            }
        }
    }

    private func finish(message: String, note: String) {
        DispatchQueue.main.async {
            self.isIndeterminate = false
            self.progress = 1.0
            self.statusText = message
            self.footerNote = note
            self.isError = false
            self.isFinished = true
        }
    }

    private func fail(message: String, note: String) {
        DispatchQueue.main.async {
            self.isIndeterminate = false
            self.statusText = message
            self.footerNote = note
            self.isError = true
            self.isFinished = true
        }
    }

    private func performInstall() {
        guard let payloadURL = locatePayloadApp() else {
            fail(
                message: "Unable to complete install. Please try again.",
                note: "Application payload was not found inside the installer."
            )
            return
        }

        let targetURL = URL(fileURLWithPath: Self.targetAppPath)
        let fm = FileManager.default

        setProgress(0.08, indeterminate: true)

        // Compute total bytes silently for smooth progress (never shows filenames).
        let totalBytes = max(directoryByteSize(at: payloadURL), 1)

        // Check if /Applications is directly writable; if not, elevate via macOS dialog.
        let parentDir = targetURL.deletingLastPathComponent()
        if !fm.isWritableFile(atPath: parentDir.path) {
            setProgress(0.35, indeterminate: true)
            let ok = runElevatedShell(
                "rm -rf '/Applications/Vault Toss.app' && /usr/bin/ditto '\(escapeSingleQuotes(payloadURL.path))' '/Applications/Vault Toss.app' && xattr -cr '/Applications/Vault Toss.app' >/dev/null 2>&1 || true"
            )
            if ok {
                finish(
                    message: "Vault Toss is installed",
                    note: "Installed permanently to /Applications/Vault Toss.app."
                )
            } else {
                fail(
                    message: "Unable to complete install. Please try again.",
                    note: "Administrator permission is required to write to /Applications."
                )
            }
            return
        }

        // Remove any previous copy cleanly before installing.
        if fm.fileExists(atPath: targetURL.path) {
            try? fm.removeItem(at: targetURL)
        }

        // Copy silently in background while polling destination size (never displays filenames).
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
        process.arguments = [payloadURL.path, targetURL.path]
        process.standardOutput = Pipe()
        process.standardError = Pipe()

        do {
            try process.run()
        } catch {
            fail(
                message: "Unable to complete install. Please try again.",
                note: "Close the installer and try running setup again."
            )
            return
        }

        setProgress(0.05, indeterminate: false)
        while process.isRunning {
            let copied = directoryByteSize(at: targetURL)
            let ratio = min(0.96, max(0.05, Double(copied) / Double(totalBytes)))
            setProgress(ratio, indeterminate: false)
            Thread.sleep(forTimeInterval: 0.12)
        }

        process.waitUntilExit()
        if process.terminationStatus != 0 {
            fail(
                message: "Unable to complete install. Please try again.",
                note: "Close the installer and try running setup again."
            )
            return
        }

        // Clear quarantine flag silently if present.
        let xattr = Process()
        xattr.executableURL = URL(fileURLWithPath: "/usr/bin/xattr")
        xattr.arguments = ["-cr", targetURL.path]
        xattr.standardOutput = Pipe()
        xattr.standardError = Pipe()
        try? xattr.run()
        xattr.waitUntilExit()

        finish(
            message: "Vault Toss is installed",
            note: "Installed permanently to /Applications/Vault Toss.app."
        )
    }

    private func performUninstall() {
        let targetURL = URL(fileURLWithPath: Self.targetAppPath)
        let fm = FileManager.default

        setProgress(0.25, indeterminate: true)

        if fm.fileExists(atPath: targetURL.path) {
            if fm.isDeletableFile(atPath: targetURL.path) {
                do {
                    try fm.removeItem(at: targetURL)
                } catch {
                    let ok = runElevatedShell("rm -rf '/Applications/Vault Toss.app'")
                    if !ok {
                        fail(
                            message: "Unable to complete uninstall. Please try again.",
                            note: "Administrator permission is required to remove /Applications/Vault Toss.app."
                        )
                        return
                    }
                }
            } else {
                let ok = runElevatedShell("rm -rf '/Applications/Vault Toss.app'")
                if !ok {
                    fail(
                        message: "Unable to complete uninstall. Please try again.",
                        note: "Administrator permission is required to remove /Applications/Vault Toss.app."
                    )
                    return
                }
            }
        }

        setProgress(0.78, indeterminate: false)

        // Forget optional .pkg receipt cleanly if present.
        let pkgutil = Process()
        pkgutil.executableURL = URL(fileURLWithPath: "/usr/sbin/pkgutil")
        pkgutil.arguments = ["--forget", "com.vaulttoss.xr"]
        pkgutil.standardOutput = Pipe()
        pkgutil.standardError = Pipe()
        try? pkgutil.run()
        pkgutil.waitUntilExit()

        finish(
            message: "Vault Toss has been uninstalled",
            note: "Removed cleanly from /Applications/Vault Toss.app."
        )
    }

    private func locatePayloadApp() -> URL? {
        guard let resURL = Bundle.main.resourceURL else { return nil }
        let candidates = [
            resURL.appendingPathComponent("Vault Toss.app"),
            resURL.appendingPathComponent("Vault Toss XR.app"),
        ]
        let fm = FileManager.default
        return candidates.first(where: { fm.fileExists(atPath: $0.path) })
    }

    private func directoryByteSize(at url: URL) -> Int64 {
        let fm = FileManager.default
        guard let enumerator = fm.enumerator(
            at: url,
            includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey],
            options: [.skipsHiddenFiles]
        ) else { return 0 }

        var total: Int64 = 0
        for case let fileURL as URL in enumerator {
            if let values = try? fileURL.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey]),
               values.isRegularFile == true,
               let size = values.fileSize {
                total += Int64(size)
            }
        }
        return total
    }

    private func escapeSingleQuotes(_ path: String) -> String {
        path.replacingOccurrences(of: "'", with: "'\\''")
    }

    private func runElevatedShell(_ command: String) -> Bool {
        let escaped = command
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
        let script = "do shell script \"\(escaped)\" with administrator privileges"

        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")
        process.arguments = ["-e", script]
        process.standardOutput = Pipe()
        process.standardError = Pipe()

        do {
            try process.run()
            process.waitUntilExit()
            return process.terminationStatus == 0
        } catch {
            return false
        }
    }
}

// MARK: - SwiftUI Installer View

struct InstallerView: View {
    @ObservedObject var viewModel: InstallerViewModel
    @State private var shimmerOffset: CGFloat = -160

    private let yellowGradient = LinearGradient(
        gradient: Gradient(stops: [
            .init(color: Color(hex: 0xFFF2B2), location: 0.0),
            .init(color: Color(hex: 0xF4C84E), location: 0.52),
            .init(color: Color(hex: 0xD8961C), location: 1.0),
        ]),
        startPoint: .leading,
        endPoint: .trailing
    )

    private let darkBg = LinearGradient(
        gradient: Gradient(stops: [
            .init(color: Color(hex: 0x142233), location: 0.0),
            .init(color: Color(hex: 0x0C1520), location: 0.52),
            .init(color: Color(hex: 0x060A10), location: 1.0),
        ]),
        startPoint: .topLeading,
        endPoint: .bottomTrailing
    )

    private let borderGradient = LinearGradient(
        gradient: Gradient(stops: [
            .init(color: Color(hex: 0xF4C84E, opacity: 0.35), location: 0.0),
            .init(color: Color(hex: 0x2C3E52), location: 0.45),
            .init(color: Color(hex: 0x1E2B3A), location: 1.0),
        ]),
        startPoint: .topLeading,
        endPoint: .bottomTrailing
    )

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .fill(darkBg)
                .overlay(
                    RadialGradient(
                        gradient: Gradient(colors: [
                            Color(hex: 0xF5C84B, opacity: 0.16),
                            Color(hex: 0xF5C84B, opacity: 0.0),
                        ]),
                        center: UnitPoint(x: 0.86, y: 0.12),
                        startRadius: 4,
                        endRadius: 230
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(borderGradient, lineWidth: 1)
                )
                .shadow(color: .black.opacity(0.55), radius: 22, x: 0, y: 10)

            VStack(alignment: .leading, spacing: 0) {
                // Header: Emblem + Title "Vault Toss"
                HStack(spacing: 15) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                            .fill(
                                LinearGradient(
                                    colors: [Color(hex: 0x283546), Color(hex: 0x141C27)],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 12, style: .continuous)
                                    .strokeBorder(Color(hex: 0xF4C84E, opacity: 0.35), lineWidth: 1)
                            )
                            .frame(width: 44, height: 44)

                        Circle()
                            .strokeBorder(yellowGradient, lineWidth: 2)
                            .frame(width: 20, height: 20)

                        DiamondShape()
                            .fill(yellowGradient)
                            .frame(width: 8.5, height: 11)
                    }

                    VStack(alignment: .leading, spacing: 2) {
                        Text("Vault Toss")
                            .font(interFont(size: 25, weight: .bold))
                            .foregroundColor(Color(hex: 0xF4F7FA))

                        Text("/Applications/Vault Toss.app")
                            .font(interFont(size: 12, weight: .regular))
                            .foregroundColor(Color(hex: 0x8A9BB0))
                    }
                }

                Spacer()

                // Status line (NEVER displays individual filenames)
                HStack {
                    Text(viewModel.statusText)
                        .font(interFont(size: 13.5, weight: .medium))
                        .foregroundColor(Color(hex: 0xDCE4EE))
                        .lineLimit(1)

                    Spacer()

                    if !viewModel.isError {
                        Text("\(Int((viewModel.progress * 100).rounded()))%")
                            .font(interFont(size: 12.5, weight: .semibold).monospacedDigit())
                            .foregroundColor(Color(hex: 0xF4C84E))
                    }
                }
                .padding(.bottom, 10)

                // Gradient yellow progress line
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule()
                            .fill(Color(hex: 0x1A2634))
                            .frame(height: 7)

                        if viewModel.isIndeterminate {
                            Capsule()
                                .fill(yellowGradient)
                                .frame(width: 148, height: 7)
                                .offset(x: shimmerOffset)
                                .shadow(color: Color(hex: 0xF4C84E, opacity: 0.42), radius: 8)
                                .onAppear {
                                    shimmerOffset = -156
                                    withAnimation(
                                        .easeInOut(duration: 1.25)
                                            .repeatForever(autoreverses: false)
                                    ) {
                                        shimmerOffset = geo.size.width + 16
                                    }
                                }
                        } else {
                            Capsule()
                                .fill(yellowGradient)
                                .frame(width: max(0, geo.size.width * CGFloat(viewModel.progress)), height: 7)
                                .shadow(color: Color(hex: 0xF4C84E, opacity: 0.45), radius: 10)
                        }
                    }
                }
                .frame(height: 7)
                .clipShape(Capsule())

                if viewModel.isFinished {
                    HStack(spacing: 12) {
                        Text(viewModel.footerNote)
                            .font(interFont(size: 11.5, weight: .regular))
                            .foregroundColor(Color(hex: 0x8294AA))
                            .lineLimit(1)

                        Spacer()

                        Button(action: { NSApplication.shared.terminate(nil) }) {
                            Text(viewModel.isError ? "Close" : "Finish")
                                .font(interFont(size: 13.5, weight: .semibold))
                                .foregroundColor(Color(hex: 0x0B1118))
                                .padding(.horizontal, 28)
                                .padding(.vertical, 10)
                                .background(
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .fill(yellowGradient)
                                )
                        }
                        .buttonStyle(.plain)
                        .keyboardShortcut(.defaultAction)
                    }
                    .padding(.top, 20)
                }
            }
            .padding(.horizontal, 34)
            .padding(.top, 30)
            .padding(.bottom, 28)
        }
        .padding(14)
        .frame(width: 520, height: 296)
        .onAppear {
            viewModel.start()
        }
    }
}

struct DiamondShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.midX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.midY))
        path.closeSubpath()
        return path
    }
}

extension Color {
    init(hex: UInt32, opacity: Double = 1.0) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0,
            opacity: opacity
        )
    }
}

// MARK: - AppDelegate & Entry Point

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var window: NSWindow?

    func applicationDidFinishLaunching(_ notification: Notification) {
        registerBundledInterFonts()

        let isUninstall = CommandLine.arguments.contains("--uninstall")
        let viewModel = InstallerViewModel(isUninstall: isUninstall)
        let rootView = InstallerView(viewModel: viewModel)

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 520, height: 296),
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )
        window.title = "Vault Toss"
        window.isOpaque = false
        window.backgroundColor = .clear
        window.hasShadow = false
        window.isMovableByWindowBackground = true
        window.center()
        window.contentView = NSHostingView(rootView: rootView)
        window.makeKeyAndOrderFront(nil)
        self.window = window

        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
