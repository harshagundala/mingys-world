import { randomUUID } from "node:crypto";
import type Redis from "ioredis";
import type WebSocket from "ws";
import { redis } from "../store.ts";
import { createState, reduce } from "./rules.ts";
import type { Role, SupperAction, SupperState } from "./rules.ts";

const prefix = process.env.SUPPER_WORLD_KEY || "mingy:supper:v1";
const instance = randomUUID();
const rooms = new Map<string, Map<string, WebSocket>>();
let subscriber: Redis | undefined;
const roomKey = (room: string) => `${prefix}:${room}`;
const eventKey = (room: string) => `${roomKey(room)}:events`;
const seatKey = (room: string, role: number) => `${roomKey(room)}:seat:${role}`;
const seatTTL = 24;

type Packet = { type: string; [key: string]: unknown };
function send(ws: WebSocket, packet: Packet) {
  if (ws.readyState !== 1) return;
  if (ws.bufferedAmount > 500000) {
    ws.close(4000, "Refreshing connection");
    return;
  }
  if (ws.bufferedAmount > 64000 && ["voice", "video"].includes(packet.type))
    return;
  ws.send(JSON.stringify(packet));
}
function deliver(room: string, packet: Packet) {
  const active = rooms.get(room);
  if (!active) return;
  if (packet.type === "replace") {
    active.get(String(packet.old))?.close(4410, "Seat open in another tab");
    return;
  }
  for (const [id, ws] of active) {
    if (id !== packet.exclude) send(ws, packet);
  }
}
async function relay(room: string, packet: Packet) {
  deliver(room, packet);
  await redis.publish(eventKey(room), JSON.stringify({ ...packet, instance }));
}
async function subscribe(room: string) {
  if (!subscriber) {
    subscriber = redis.duplicate();
    subscriber.on("error", () => {});
    subscriber.on("message", (channel, message) => {
      try {
        const packet = JSON.parse(message);
        if (packet.instance !== instance) {
          const room = channel.slice(prefix.length + 1, -":events".length);
          deliver(room, packet);
        }
      } catch {}
    });
  }
  await subscriber.subscribe(eventKey(room));
}
async function publicRoom() {
  return (await redis.eval(
    "redis.call('SET',KEYS[1],ARGV[1],'NX'); return redis.call('GET',KEYS[1])",
    1,
    `${prefix}:entrance`,
    randomUUID(),
  )) as string;
}
// Take the lease, remember the player's preferred seat and initialize the save
// in one operation. A refreshed browser can reclaim its own active connection.
const claim = `
local pref=tonumber(ARGV[1])
local seats=redis.call('MGET', KEYS[3], KEYS[4])
local owners=redis.call('HMGET', KEYS[2], '0','1')
local role=pref
if owners[1]==ARGV[2] then role=0
elseif owners[2]==ARGV[2] then role=1
elseif seats[pref+1] then
  role=1-pref
  if seats[role+1] then return {-1} end
end
redis.call('HSET',KEYS[2],tostring(role),ARGV[2])
redis.call('SET',KEYS[3+role],ARGV[3],'EX',ARGV[4])
redis.call('SET',KEYS[1],ARGV[5],'NX')
return {role,seats[role+1],seats[2-role],redis.call('GET',KEYS[1])}
`;
const seatSnapshot = `
local owner=redis.call('GET',KEYS[1])
if not owner then return {-1} end
if owner~=ARGV[1] then return {0} end
redis.call('EXPIRE',KEYS[1],ARGV[2])
return {1,redis.call('GET',KEYS[2]),redis.call('GET',KEYS[3])}
`;
// Compare the complete previous snapshot AND the active seat at commit time.
// Re-run the pure reducer after contention; an expired socket cannot publish a write.
const commit = `
local owner=redis.call('GET',KEYS[1])
if not owner then return -2 end
if owner~=ARGV[1] then return -1 end
if redis.call('GET',KEYS[2])~=ARGV[2] then return 0 end
redis.call('SET',KEYS[2],ARGV[3])
redis.call('EXPIRE',KEYS[1],ARGV[4])
return 1
`;
const release = `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0`;

function isAction(action: unknown): action is SupperAction {
  if (!action || typeof action !== "object") return false;
  const a = action as SupperAction;
  return (
    typeof a.id === "string" &&
    a.id.length > 0 &&
    a.id.length <= 100 &&
    typeof a.key === "string" &&
    a.key.length > 0 &&
    a.key.length <= 220 &&
    Number.isSafeInteger(a.revision) &&
    a.revision >= 0 &&
    (a.value === undefined || Number.isFinite(a.value))
  );
}

export function attachSupper(ws: WebSocket) {
  const id = randomUUID();
  let room = "",
    role: Role = 0,
    ready = false,
    joining = false,
    closed = false;
  let lastHeard = Date.now(),
    lastCheck = 0,
    checking = false;
  let lastVoice = 0,
    lastVideo = 0,
    queue = Promise.resolve();
  const refresh = async () => {
    const result = (await redis.eval(
      seatSnapshot,
      3,
      seatKey(room, role),
      seatKey(room, 1 - role),
      roomKey(room),
      id,
      seatTTL,
    )) as [number, string | null, string | null];
    if (result[0] !== 1) {
      ws.close(
        result[0] === -1 ? 4000 : 4410,
        result[0] === -1 ? "Refreshing connection" : "Seat open in another tab",
      );
      return;
    }
    if (result[2])
      send(ws, {
        type: "sync",
        peer: !!result[1],
        peerId: result[1],
        state: JSON.parse(result[2]),
      });
  };
  const relinquish = async () => {
    if (!room) return;
    const members = rooms.get(room);
    members?.delete(id);
    if (members && !members.size) {
      rooms.delete(room);
      void subscriber?.unsubscribe(eventKey(room)).catch(() => {});
    }
    if (await redis.eval(release, 1, seatKey(room, role), id))
      await relay(room, { type: "left", role, connection: id, exclude: id });
  };
  const heartbeat = setInterval(() => {
    if (Date.now() - lastHeard > 19000) {
      ws.close(4001, "Connection paused");
      return;
    }
    send(ws, { type: "ping" });
    if (ready && !checking && Date.now() - lastCheck > 3500) {
      lastCheck = Date.now();
      checking = true;
      void refresh()
        .catch(() => {})
        .finally(() => {
          checking = false;
        });
    }
  }, 2000);
  async function join(msg: any) {
    if (joining || ready) return;
    joining = true;
    if (
      (msg.room &&
        (typeof msg.room !== "string" ||
          !/^[a-zA-Z0-9_-]{20,64}$/.test(msg.room))) ||
      ![0, 1].includes(msg.role) ||
      typeof msg.playerId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(msg.playerId)
    ) {
      ws.close(4400, "Invalid invitation");
      return;
    }
    const target = msg.room || (await publicRoom());
    if (closed) return;
    const base = roomKey(target);
    const result = (await redis.eval(
      claim,
      4,
      base,
      `${base}:owners`,
      seatKey(target, 0),
      seatKey(target, 1),
      msg.role,
      msg.playerId,
      id,
      seatTTL,
      JSON.stringify(createState()),
    )) as [number, string | null, string | null, string];
    if (result[0] === -1) {
      send(ws, {
        type: "fatal",
        message:
          "Both seats are taken. Check your invitation or close the other device.",
      });
      ws.close(4409, "Both seats taken");
      return;
    }
    room = target;
    role = result[0] as Role;
    if (closed) {
      await relinquish();
      return;
    }
    if (!rooms.has(room)) rooms.set(room, new Map());
    rooms.get(room)!.set(id, ws);
    // Subscribe before reading the welcome snapshot so interleaved commits
    // cannot fall into the gap between joining and receiving room events.
    await subscribe(room);
    if (closed) return;
    if (result[1]) await relay(room, { type: "replace", old: result[1] });
    const [raw, partner] = await redis.mget(base, seatKey(room, 1 - role));
    if (closed) return;
    ready = true;
    send(ws, {
      type: "welcome",
      role,
      room,
      state: JSON.parse(raw || result[3]),
      peer: !!partner,
      peerId: partner,
    });
    await relay(room, { type: "joined", role, connection: id, exclude: id });
  }
  async function act(action: SupperAction) {
    const base = roomKey(room),
      seat = seatKey(room, role);
    for (let attempt = 0; attempt < 12; attempt++) {
      if (closed) return;
      const [owner, raw] = await redis.mget(seat, base);
      if (owner !== id || !raw) {
        ws.close(owner && owner !== id ? 4410 : 4000, "Seat changed");
        return;
      }
      const state: SupperState = JSON.parse(raw);
      const next = reduce(state, role, action);
      if (state === next) {
        send(ws, { type: "ack", id: action.id, state });
        return;
      }
      const stored = await redis.eval(
        commit,
        2,
        seat,
        base,
        id,
        raw,
        JSON.stringify(next),
        seatTTL,
      );
      if (stored === -1 || stored === -2) {
        ws.close(stored === -1 ? 4410 : 4000, "Seat changed");
        return;
      }
      if (stored === 0) continue;
      send(ws, { type: "ack", id: action.id, state: next });
      await relay(room, { type: "state", state: next, exclude: id });
      return;
    }
    throw new Error("Retry action");
  }
  ws.on("error", () => {});
  ws.on("close", () => {
    closed = true;
    ready = false;
    clearInterval(heartbeat);
    void relinquish().catch(() => {});
  });
  ws.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    lastHeard = Date.now();
    if (m.type === "join") {
      void join(m).catch(() => ws.close(4000, "Refreshing connection"));
      return;
    }
    if (!ready || closed) return;
    if (m.type === "action" && isAction(m.action)) {
      queue = queue
        .then(() => act(m.action))
        .catch(() => send(ws, { type: "retry", id: m.action.id }));
      return;
    }
    let payload: Packet | undefined;
    if (
      m.type === "rtc" &&
      m.data &&
      typeof m.data === "object" &&
      JSON.stringify(m.data).length < 24000
    )
      payload = { type: "rtc", data: m.data };
    else if (m.type === "media")
      payload = { type: "media", camera: !!m.camera, mic: !!m.mic };
    else if (
      m.type === "voice" &&
      Date.now() - lastVoice >= 50 &&
      typeof m.pcm === "string" &&
      m.pcm.length <= 12000 &&
      /^[A-Za-z0-9+/=]+$/.test(m.pcm)
    ) {
      lastVoice = Date.now();
      payload = { type: "voice", pcm: m.pcm };
    } else if (
      m.type === "video" &&
      Date.now() - lastVideo >= 140 &&
      typeof m.frame === "string" &&
      m.frame.length <= 32000 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.frame)
    ) {
      lastVideo = Date.now();
      payload = { type: "video", frame: m.frame };
    }
    if (payload)
      void relay(room, { ...payload, role, connection: id, exclude: id }).catch(
        () => {},
      );
  });
}
