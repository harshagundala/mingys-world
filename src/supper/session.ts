import type {
  Role,
  SupperAction,
  SupperState,
} from "../../server/supper/rules";

export type SupperSnapshot = {
  status: "idle" | "connecting" | "connected" | "reconnecting" | "error";
  state: SupperState | null;
  role: Role;
  room: string;
  peer: boolean;
  pending: number;
  error: string;
};
const initial = (): SupperSnapshot => ({
  status: "idle",
  state: null,
  role: 0,
  room: "",
  peer: false,
  pending: 0,
  error: "",
});
const roomPattern = /^[a-zA-Z0-9_-]{20,64}$/;

export class SupperSession extends EventTarget {
  snapshot = initial();
  private ws: WebSocket | null = null;
  private retryTimer = 0;
  private ticker = 0;
  private retries = 0;
  private lastPacket = 0;
  private lastSend = 0;
  private peerId = "";
  private playerId = "";
  private requested = "";
  private pending: SupperAction | null = null;
  private listeners = new Set<() => void>();
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(change: Partial<SupperSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
  private event(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
  enter(role: Role, room = "") {
    this.stopConnection();
    const hashRoom =
      new URLSearchParams(location.hash.slice(1)).get("room") || "";
    this.requested = room || hashRoom;
    if (this.requested && !roomPattern.test(this.requested)) {
      this.update({
        ...initial(),
        status: "error",
        error: "This invitation is incomplete. Open the full link to join.",
      });
      return;
    }
    const storedId = localStorage.getItem("supper-device");
    this.playerId =
      storedId && /^[a-f0-9-]{36}$/.test(storedId)
        ? storedId
        : crypto.randomUUID();
    localStorage.setItem("supper-device", this.playerId);
    this.retries = 0;
    this.pending = null;
    this.peerId = "";
    this.update({
      ...initial(),
      status: "connecting",
      role,
      room: this.requested,
    });
    window.addEventListener("online", this.wake);
    document.addEventListener("visibilitychange", this.wake);
    this.ticker = window.setInterval(() => {
      if (Date.now() - this.lastPacket > 12500) {
        this.connect();
      } else if (
        this.snapshot.status === "connected" &&
        this.pending &&
        Date.now() - this.lastSend > 1800
      ) {
        this.submitPending();
      }
    }, 1000);
    this.connect();
  }
  private wake = () => {
    if (
      !document.hidden &&
      (Date.now() - this.lastPacket > 6500 ||
        this.snapshot.status === "reconnecting")
    )
      this.connect();
  };
  private setPeer(connection: string) {
    if (connection === this.peerId) return;
    const old = this.peerId;
    this.peerId = connection;
    this.update({ peer: !!connection });
    if (old) this.event("peer-left");
    if (connection) this.event("peer-joined");
  }
  private connect() {
    clearTimeout(this.retryTimer);
    const old = this.ws;
    this.ws = null;
    old?.close();
    this.lastPacket = Date.now();
    if (this.snapshot.status === "connected")
      this.update({ status: "reconnecting" });
    this.setPeer("");
    const ws = new WebSocket(
      `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/ws?game=supper`,
    );
    this.ws = ws;
    let newest: SupperState | null = this.snapshot.state;
    ws.onopen = () => {
      if (this.ws === ws)
        this.send({
          type: "join",
          playerId: this.playerId,
          room: this.requested,
          role: this.snapshot.role,
        });
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.lastPacket = Date.now();
      if (m.type === "ping") {
        this.send({ type: "pong" });
        return;
      }
      const newer = m.state && (!newest || m.state.version > newest.version);
      if (newer) newest = m.state;
      if (m.type === "welcome") {
        this.retries = 0;
        this.requested = m.room;
        this.peerId = m.peerId || "";
        const url = new URL(location.href);
        const hash = new URLSearchParams(url.hash.slice(1));
        hash.set("room", m.room);
        url.hash = hash.toString();
        history.replaceState(null, "", url);
        localStorage.setItem("supper-role", String(m.role));
        this.pending ||= this.restorePending(m.room);
        this.update({
          state: newest,
          role: m.role,
          room: m.room,
          status: "connected",
          error: "",
          peer: !!m.peer,
          pending: Number(!!this.pending),
        });
        this.event("welcome", m);
        this.submitPending();
        return;
      }
      if (m.type === "fatal") {
        this.setPeer("");
        this.stopConnection();
        this.event("leave");
        this.update({ status: "error", error: m.message, peer: false });
        return;
      }
      if (this.snapshot.status !== "connected") return;
      if (m.type === "ack") {
        if (this.pending?.id === m.id) {
          this.pending = null;
          this.persist();
          this.update({ state: newest, pending: 0 });
          this.event("ack", m);
        } else if (newer) this.update({ state: newest });
        return;
      }
      if (newer) this.update({ state: newest });
      if (m.type === "joined" && m.role !== this.snapshot.role)
        this.setPeer(m.connection || "");
      if (m.type === "left" && m.connection === this.peerId) this.setPeer("");
      if (m.type === "sync") this.setPeer(m.peerId || "");
      if (
        ["voice", "video", "media", "rtc"].includes(m.type) &&
        m.role !== this.snapshot.role &&
        m.connection === this.peerId
      )
        this.event(m.type, m);
    };
    ws.onerror = () => {};
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.setPeer("");
      if ([4400, 4409, 4410].includes(e.code)) {
        this.stopConnection();
        this.event("leave");
        this.update({
          status: "error",
          error:
            e.code === 4410
              ? "This seat is open in another tab. Rejoin to play here."
              : e.code === 4409
                ? "Both seats are taken. Check your invitation or close the other device."
                : "This invitation is incomplete.",
        });
        return;
      }
      this.update({ status: "reconnecting" });
      this.retryTimer = window.setTimeout(
        () => this.connect(),
        Math.min(3000, 250 * 2 ** this.retries++) + Math.random() * 120,
      );
    };
  }
  send(data: Record<string, unknown>) {
    const ws = this.ws;
    if (!ws || ws.readyState !== 1) return false;
    if (
      ws.bufferedAmount > 64000 &&
      (data.type === "voice" || data.type === "video")
    )
      return false;
    if (ws.bufferedAmount > 500000) {
      this.connect();
      return false;
    }
    try {
      ws.send(JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
  private restorePending(room: string): SupperAction | null {
    try {
      const entry = JSON.parse(
        sessionStorage.getItem(`supper-action:${room}`) || "null",
      );
      return entry?.playerId === this.playerId && entry.action?.id
        ? entry.action
        : null;
    } catch {
      return null;
    }
  }
  private persist() {
    const key = `supper-action:${this.requested}`;
    try {
      if (this.pending)
        sessionStorage.setItem(
          key,
          JSON.stringify({ playerId: this.playerId, action: this.pending }),
        );
      else sessionStorage.removeItem(key);
    } catch {} // An in-memory retry remains available when tab storage is full.
  }
  private submitPending() {
    if (!this.pending || this.snapshot.status !== "connected") return;
    this.lastSend = Date.now();
    this.send({ type: "action", action: this.pending });
  }
  act(command: Omit<SupperAction, "id">) {
    if (this.pending || this.snapshot.status !== "connected") return false;
    this.pending = { ...command, id: crypto.randomUUID() };
    this.persist();
    this.update({ pending: 1 });
    this.submitPending();
    return true;
  }
  private stopConnection() {
    clearTimeout(this.retryTimer);
    clearInterval(this.ticker);
    window.removeEventListener("online", this.wake);
    document.removeEventListener("visibilitychange", this.wake);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
  leave() {
    this.stopConnection();
    this.setPeer("");
    this.pending = null;
    this.update(initial());
    this.event("leave");
  }
}
export const session = new SupperSession();
