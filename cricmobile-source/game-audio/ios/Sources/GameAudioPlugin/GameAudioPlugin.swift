import AVFoundation
import Capacitor
import UIKit

// WKWebView can either mix with music or ignore the silent switch, never both. A native session can:
// .playback ignores the switch, .mixWithOthers leaves the user's music playing and keeps us out of Now Playing.
@objc(GameAudioPlugin)
public class GameAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GameAudioPlugin"
    public let jsName = "GameAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "load", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "loop", returnType: CAPPluginReturnPromise)
    ]
    private let queue = DispatchQueue(label: "game-audio", qos: .userInteractive)
    // Everything below is only touched on `queue`
    private var sounds: [String: [AVAudioPlayer]] = [:]
    private var files: [String: (data: Data, voices: Int)] = [:] // kept to rebuild the players
    private var looping: String?
    private var foreground = true

    override public func load() {
        queue.async { self.configure() }
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        nc.addObserver(self, selector: #selector(reset), name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
        nc.addObserver(self, selector: #selector(entered), name: UIApplication.didBecomeActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(left), name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    private func configure() {
        let s = AVAudioSession.sharedInstance()
        if s.category == .playback && s.categoryOptions.contains(.mixWithOthers) { return }
        do { try s.setCategory(.playback, mode: .default, options: [.mixWithOthers]) } catch { CAPLog.print("GameAudio session: \(error)") }
    }

    private func make(_ id: String) throws {
        guard let f = files[id] else { return }
        sounds[id] = try (0..<f.voices).map { _ in try AVAudioPlayer(data: f.data) }
    }

    // Returns nil once playing, or why it would not. A refused start gets the session switched back on and one more go
    private func start(_ p: AVAudioPlayer) -> String? {
        configure()
        if p.play() { return nil }
        do { try AVAudioSession.sharedInstance().setActive(true) } catch { return error.localizedDescription }
        return p.play() ? nil : "player did not start"
    }

    private func resumeLoop() {
        guard foreground, let id = looping, let p = sounds[id]?.first, !p.isPlaying else { return }
        p.numberOfLoops = -1
        if let e = start(p) { CAPLog.print("GameAudio loop: \(e)") }
    }

    @objc private func interrupted(_ n: Notification) {
        guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, raw == AVAudioSession.InterruptionType.ended.rawValue else { return }
        queue.async { self.resumeLoop() }
    }
    // iOS restarted its audio service, which leaves every player dead
    @objc private func reset() {
        queue.async {
            self.configure()
            for id in self.files.keys { try? self.make(id) }
            self.resumeLoop()
        }
    }
    @objc private func entered() { queue.async { self.foreground = true; self.resumeLoop() } }
    @objc private func left() {
        queue.async {
            self.foreground = false
            self.sounds.values.forEach { $0.forEach { $0.pause() } }
        }
    }

    // id, data (base64 WAV), voices (how many copies may overlap)
    @objc func load(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let b64 = call.getString("data"), let data = Data(base64Encoded: b64) else { call.reject("bad sound"); return }
        let voices = max(1, call.getInt("voices") ?? 1)
        queue.async {
            do {
                self.files[id] = (data, voices)
                try self.make(id)
                self.resumeLoop()
                call.resolve()
            } catch { call.reject("cannot load \(id)", nil, error) }
        }
    }

    @objc func play(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        queue.async {
            guard self.foreground, let ps = self.sounds[id], let p = ps.first(where: { !$0.isPlaying }) ?? ps.first else {
                call.resolve(["playing": false, "error": self.foreground ? "sound not loaded" : "app in background"])
                return
            }
            p.currentTime = 0
            if let e = self.start(p) { call.resolve(["playing": false, "error": e]) } else { call.resolve(["playing": true]) }
        }
    }

    // Starts the looping sound with this id; no id stops it
    @objc func loop(_ call: CAPPluginCall) {
        let id = call.getString("id")
        queue.async {
            if let old = self.looping, old != id { self.sounds[old]?.first?.pause() }
            self.looping = id
            self.resumeLoop()
            call.resolve()
        }
    }
}
