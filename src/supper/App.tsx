import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Camera,
  CameraOff,
  Check,
  Link as LinkIcon,
  Mic,
  MicOff,
  Ticket,
  TrainFront,
  Volume2,
  VolumeX,
} from "lucide-react";
import { session } from "./session";
import { media } from "./media";
import { trainSound } from "./sound";
import type { Role, SupperAction } from "../../server/supper/rules";
import "./supper.css";

const Play = lazy(() => import("./Play"));
const names = ["Harsha", "Mingy"] as const;
const invite = () =>
  new URLSearchParams(location.hash.slice(1)).get("room") || "";
const rolePreference = (): Role =>
  localStorage.getItem("supper-role") === "1" ? 1 : 0;

function restoreCallPreferences() {
  for (const kind of ["camera", "mic"] as const) {
    if (localStorage.getItem("supper-" + kind) === "true")
      void media.enable(kind).catch(() => {});
  }
}

function VideoPicture({ remote }: { remote: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const stream = remote ? media.remote : media.stream;
  const relayed = remote && media.mode !== "direct" && !!media.frame;
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = stream;
    void element.play().catch(() => {});
    return () => {
      element.srcObject = null;
    };
  }, [stream, relayed]);
  return relayed ? (
    <img src={media.frame} alt="Partner’s live camera" />
  ) : (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      aria-label={remote ? "Partner’s live camera" : "Your live camera"}
    />
  );
}

function Crew({
  role,
  peer,
  connected,
}: {
  role: Role;
  peer: boolean;
  connected: boolean;
}) {
  const [, redraw] = useState(0);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState({ camera: false, mic: false });
  useEffect(() => {
    const changed = () => redraw((i) => i + 1);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  async function toggle(kind: "camera" | "mic") {
    setProblem("");
    setBusy((s) => ({ ...s, [kind]: true }));
    try {
      const enabled = kind === "camera" ? media.cameraOn : media.micOn;
      if (enabled) media.disable(kind);
      else await media.enable(kind);
      localStorage.setItem("supper-" + kind, String(!enabled));
    } catch (e) {
      setProblem(
        e instanceof Error ? e.message : "Could not open this device.",
      );
    } finally {
      setBusy((s) => ({ ...s, [kind]: false }));
    }
  }
  return (
    <div className="supper-crew">
      <div
        className={"supper-presence" + (connected && peer ? " together" : "")}
        role="status"
      >
        <i />
        {!connected
          ? "Reconnecting…"
          : peer
            ? names[1 - role] + " aboard"
            : "Waiting for " + names[1 - role]}
      </div>
      <div className="supper-media">
        <button
          className="rail-icon"
          type="button"
          onClick={() => void toggle("mic")}
          disabled={busy.mic}
          title={media.micOn ? "Mute microphone" : "Turn on microphone"}
          aria-label={media.micOn ? "Mute microphone" : "Turn on microphone"}
          aria-pressed={media.micOn}
        >
          {media.micOn ? <Mic /> : <MicOff />}
        </button>
        <button
          className="rail-icon"
          type="button"
          onClick={() => void toggle("camera")}
          disabled={busy.camera}
          title={media.cameraOn ? "Turn off camera" : "Turn on camera"}
          aria-label={media.cameraOn ? "Turn off camera" : "Turn on camera"}
          aria-pressed={media.cameraOn}
        >
          {media.cameraOn ? <Camera /> : <CameraOff />}
        </button>
      </div>
      {(media.cameraOn || (peer && media.remoteCamera)) && (
        <div className="crew-pictures">
          {media.cameraOn && (
            <figure>
              <VideoPicture remote={false} />
              <figcaption>You</figcaption>
            </figure>
          )}
          {peer && media.remoteCamera && (
            <figure>
              <VideoPicture remote />
              <figcaption>{names[1 - role]}</figcaption>
            </figure>
          )}
        </div>
      )}
      {problem && (
        <div className="rail-problem" role="status">
          {problem}{" "}
          <button type="button" onClick={() => setProblem("")}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

function Invitation() {
  const [copied, setCopied] = useState(false),
    [manual, setManual] = useState(false);
  const expiry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(expiry.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      clearTimeout(expiry.current);
      expiry.current = setTimeout(() => setCopied(false), 2400);
    } catch {
      setManual((v) => !v);
    }
  }
  return (
    <div className="supper-invite">
      <button
        className="rail-icon"
        type="button"
        title={copied ? "Invitation copied" : "Copy invitation"}
        aria-label={copied ? "Invitation copied" : "Copy invitation"}
        onClick={() => void copy()}
      >
        {copied ? <Check /> : <LinkIcon />}
      </button>
      {copied && (
        <span className="invite-note" role="status">
          Invitation copied
        </span>
      )}
      {manual && (
        <label className="manual-invite">
          Invitation link
          <input
            readOnly
            value={location.href}
            onFocus={(e) => e.currentTarget.select()}
            autoFocus
          />
        </label>
      )}
    </div>
  );
}

function Lobby({
  role,
  setRole,
  onBoard,
  status,
  error,
}: {
  role: Role;
  setRole: (r: Role) => void;
  onBoard: () => void;
  status: string;
  error: string;
}) {
  const joining = status === "connecting" || status === "reconnecting";
  return (
    <main className="supper-lobby">
      <div className="supper-landscape" aria-hidden="true">
        <img src="/supper/departure.webp" alt="" fetchPriority="high" />
      </div>
      <a className="supper-back" href="/">
        <ArrowLeft size={15} /> Games
      </a>
      <section className="departure-panel">
        <div className="departure-legend">
          <i /> Thanksgiving special <i />
        </div>
        <h1 aria-label="The Gravy Train">
          The <em>Gravy</em>
          <br />
          Train
        </h1>
        <p>The dining car is yours tonight. Aprons on, both of you.</p>
        <div className="supper-ticket">
          <div className="ticket-heading">
            <Ticket size={17} />
            <span>Choose your seat</span>
          </div>
          <div
            className="supper-seats"
            role="group"
            aria-label="Choose your seat"
          >
            {names.map((name, i) => (
              <button
                key={name}
                type="button"
                disabled={joining}
                aria-pressed={role === i}
                onClick={() => setRole(i as Role)}
              >
                {role === i ? (
                  <Check size={15} />
                ) : (
                  <span className="seat-dot" />
                )}
                {name}
              </button>
            ))}
          </div>
          <button
            className="board-button"
            type="button"
            onClick={onBoard}
            disabled={joining}
          >
            <span>{joining ? "Boarding…" : "Board the train"}</span>
            <ArrowRight size={18} />
          </button>
          {error && (
            <p className="boarding-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [seat, setSeat] = useState<Role>(rolePreference);
  const [sound, setSound] = useState(
    () => localStorage.getItem("supper-sound") !== "off",
  );
  const [resumeAudio, setResumeAudio] = useState(false);
  const onAction = useCallback((command: Omit<SupperAction, "id">) => {
    session.act(command);
  }, []);
  useEffect(() => {
    const welcome = () => {
      sessionStorage.setItem("supper-boarded", session.snapshot.room);
      restoreCallPreferences();
    };
    session.addEventListener("welcome", welcome);
    window.addEventListener("supper:cue", trainSound.cue);
    const room = invite();
    if (room && sessionStorage.getItem("supper-boarded") === room) {
      session.enter(rolePreference(), room);
      setResumeAudio(true);
    }
    return () => {
      session.removeEventListener("welcome", welcome);
      window.removeEventListener("supper:cue", trainSound.cue);
      session.leave();
      trainSound.pause();
    };
  }, []);
  const startAudio = useCallback(() => {
    void media.unlock();
    trainSound.setEnabled(localStorage.getItem("supper-sound") !== "off");
  }, []);
  useEffect(() => {
    if (!resumeAudio || !snapshot.state || snapshot.status !== "connected")
      return;
    const resume = () => {
      startAudio();
      setResumeAudio(false);
    };
    window.addEventListener("pointerdown", resume, { once: true });
    window.addEventListener("keydown", resume, { once: true });
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
  }, [resumeAudio, snapshot.state, snapshot.status, startAudio]);
  const inCar = !!snapshot.state && snapshot.status !== "error";
  useEffect(() => {
    if (!inCar) {
      trainSound.pause();
      return;
    }
    const visibility = () => {
      if (document.hidden) trainSound.pause();
      else if (sound) trainSound.start();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [inCar, sound]);
  useEffect(() => {
    if (snapshot.status === "error") trainSound.pause();
  }, [snapshot.status]);
  if (!inCar || !snapshot.state)
    return (
      <Lobby
        role={seat}
        setRole={setSeat}
        status={snapshot.status}
        error={snapshot.error}
        onBoard={() => {
          startAudio();
          void import("./Play").catch(() => {});
          session.enter(seat, invite());
        }}
      />
    );
  return (
    <main className="supper-car">
      <header className="supper-bar">
        <a
          className="supper-collection-link"
          href="/"
          aria-label="Back to games"
          title="Back to games"
        >
          <ArrowLeft />
        </a>
        <div className="car-name">
          <TrainFront size={18} />
          <span>The Gravy Train</span>
        </div>
        <div className="supper-tools">
          <Crew
            role={snapshot.role}
            peer={snapshot.peer}
            connected={snapshot.status === "connected"}
          />
          <button
            className="rail-icon"
            type="button"
            aria-label={sound ? "Mute train sounds" : "Enable train sounds"}
            title={sound ? "Mute train sounds" : "Enable train sounds"}
            aria-pressed={sound}
            onClick={() => {
              trainSound.setEnabled(!sound);
              localStorage.setItem("supper-sound", sound ? "off" : "on");
              setSound(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <Invitation />
        </div>
      </header>
      <Suspense
        fallback={
          <div className="kitchen-opening">
            <AudioLines size={22} /> Opening the dining car…
          </div>
        }
      >
        <Play
          room={snapshot.room}
          state={snapshot.state}
          role={snapshot.role}
          connected={snapshot.status === "connected"}
          peer={snapshot.peer}
          pending={snapshot.pending > 0}
          onAction={onAction}
        />
      </Suspense>
    </main>
  );
}
