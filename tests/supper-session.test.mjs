import test from "node:test";
import assert from "node:assert/strict";
import { SupperSession } from "../src/supper/session.ts";

const room = "qa-supper-session-testing";
const other = "qa-another-dining-car";
globalThis.window = globalThis;
window.addEventListener = window.removeEventListener = () => {};
globalThis.document = {
  hidden: false,
  addEventListener() {},
  removeEventListener() {},
};
const store = () => {
  const records = new Map();
  return {
    getItem: (k) => records.get(k) ?? null,
    setItem: (k, v) => records.set(k, v),
    removeItem: (k) => records.delete(k),
  };
};
globalThis.localStorage = store();
globalThis.sessionStorage = store();
globalThis.history = {
  replaceState(_state, _title, url) {
    globalThis.location = new URL(url);
  },
};
class Socket {
  static latest;
  constructor(url) {
    assert.match(url, /game=supper$/);
    Socket.latest = this;
  }
  sent = [];
  bufferedAmount = 0;
  readyState = 1;
  close() {
    this.readyState = 3;
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  receive(data) {
    this.onmessage({ data: JSON.stringify(data) });
  }
}
globalThis.WebSocket = Socket;
const welcome = (version, role = 0, target = room, peerId = "") => ({
  type: "welcome",
  state: { version },
  role,
  room: target,
  peer: !!peerId,
  peerId,
});
function start(roomName = room) {
  globalThis.location = new URL("https://example.invalid/gravy-train");
  const s = new SupperSession();
  s.enter(0, roomName);
  const socket = Socket.latest;
  socket.onopen();
  return { s, socket };
}
test("a buffered update survives an older welcome, and late data from the replaced socket is ignored", (t) => {
  const { s, socket } = start();
  t.after(() => s.leave());
  socket.receive({ type: "state", state: { version: 6 } });
  socket.receive(welcome(2));
  assert.equal(s.snapshot.state.version, 6);
  assert.equal(location.hash, "#room=" + room);
  s.enter(1, other);
  Socket.latest.receive(welcome(0, 1, other));
  socket.receive(welcome(122));
  socket.onclose({ code: 4410 });
  assert.equal(s.snapshot.state.version, 0);
  assert.equal(s.snapshot.status, "connected");
  assert.equal(s.snapshot.role, 1);
});
test("a tab refresh retries exactly the original command in the original car; ACK clears durable pending", (t) => {
  const { s, socket } = start();
  socket.receive(welcome(1));
  assert.ok(s.act({ key: "stamp", revision: 1, value: 0.7 }));
  const action = socket.sent.at(-1).action;
  assert.equal(s.act({ key: "stamp", revision: 1 }), false);
  s.leave();
  const { s: different, socket: otherWs } = start(other);
  otherWs.receive(welcome(40, 0, other));
  assert.equal(
    otherWs.sent.some((m) => m.type === "action"),
    false,
  );
  different.leave();
  const { s: rejoined, socket: next } = start();
  t.after(() => rejoined.leave());
  next.receive(welcome(2));
  assert.deepEqual(next.sent.at(-1).action, action);
  next.receive({ type: "ack", id: "unrelated", state: { version: 3 } });
  assert.equal(rejoined.snapshot.pending, 1);
  next.receive({ type: "ack", id: action.id, state: { version: 2 } });
  assert.equal(rejoined.snapshot.pending, 0);
  assert.equal(rejoined.snapshot.state.version, 3);
  assert.equal(sessionStorage.getItem("supper-action:" + room), null);
});
test("stale peer packets cannot close or signal a replacement call", (t) => {
  const { s, socket } = start();
  t.after(() => s.leave());
  socket.receive(welcome(0, 0, room, "seat-1-old"));
  let signals = 0,
    joins = 0;
  s.addEventListener("rtc", () => signals++);
  s.addEventListener("peer-joined", () => joins++);
  socket.receive({ type: "joined", role: 1, connection: "seat-1-new" });
  socket.receive({ type: "left", role: 1, connection: "seat-1-old" });
  socket.receive({ type: "rtc", role: 1, connection: "seat-1-old", data: {} });
  socket.receive({ type: "rtc", role: 1, connection: "seat-1-new", data: {} });
  assert.equal(signals, 1);
  assert.equal(joins, 1);
  assert.ok(s.snapshot.peer);
  socket.receive({ type: "sync", peer: false, peerId: null });
  assert.equal(s.snapshot.peer, false);
});
