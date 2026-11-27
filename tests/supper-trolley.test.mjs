import test from "node:test";
import assert from "node:assert/strict";
import { createState, reduce, view } from "../server/supper/rules.ts";
import { trolleyAnswer, trolleyBrief } from "../server/supper/trolley.ts";

const saved = (s) => JSON.parse(JSON.stringify(s));
const crossing = () => ({
  ...createState(),
  stop: 1,
  slot: 1,
  phase: "crossing",
});
function packet(s, role, arg) {
  const option = view(s, role).controls.find((c) => c.key.endsWith("/" + arg));
  assert.ok(option, role + " missing " + arg);
  return { id: crypto.randomUUID(), revision: s.version, key: option.key };
}
function move(s, role, arg) {
  const a = packet(s, role, arg);
  const result = reduce(s, role, a);
  assert.equal(result.version, s.version + 1);
  assert.strictEqual(reduce(result, role, a), result);
  return saved(result);
}

test("each cockpit sees the clue for the other player and hand signals survive a refresh", () => {
  let s = crossing();
  const mine = trolleyBrief(s.trolley, 0);
  const guard = trolleyBrief(s.trolley, 1);
  assert.notEqual(mine.clue, guard.clue);
  assert.equal(guard.incoming, "");
  const sameRevision = packet(s, 1, "0:call");
  s = move(s, 0, "0:call");
  assert.equal(trolleyBrief(s.trolley, 1).incoming, mine.clue);
  s = saved(reduce(s, 1, sameRevision));
  assert.equal(trolleyBrief(s.trolley, 0).incoming, guard.clue);
});

test("a wrong turn stops the trolley, keeps the good handle held and exposes a usable correction", () => {
  let s = crossing();
  const good = packet(s, 1, "0:brake");
  s = move(s, 0, "0:middle");
  assert.strictEqual(reduce(s, 0, good), s);
  s = saved(reduce(s, 1, good));
  assert.deepEqual(s.trolley.locked, [null, "brake"]);
  assert.equal(s.trolley.needsHint[0], true);
  assert.match(trolleyBrief(s.trolley, 0).incoming, /right runner/);
  assert.deepEqual(
    view(s, 1).controls.map((c) => c.label),
    ["Send my signal"],
  );
  const passed = move(s, 0, "0:right");
  assert.equal(passed.trolley.beat, 1);
  assert.deepEqual(passed.trolley.needsHint, [false, false]);
  assert.strictEqual(
    reduce(passed, 1, {
      ...good,
      id: crypto.randomUUID(),
      revision: passed.version,
    }),
    passed,
  );
});

test("two wrong choices can be recovered with no clock and each cook must sign the recovered ticket", () => {
  let s = crossing();
  s = move(s, 0, "0:left");
  s = move(s, 1, "0:bell");
  assert.deepEqual(s.trolley.needsHint, [true, true]);
  for (let beat = 0; beat < 3; beat++) {
    for (const role of [1, 0])
      s = move(s, role, trolleyAnswer(s.trolley, role));
  }
  assert.equal(s.phase, "crossing");
  assert.equal(s.trolley.beat, 3);
  s = move(s, 0, "3:stamp");
  assert.equal(s.phase, "crossing");
  assert.deepEqual(s.trolley.locked, ["stamp", null]);
  assert.deepEqual(view(s, 0).controls, []);
  s = move(s, 1, "3:stamp");
  assert.equal(s.trolley.finished, true);
  assert.equal(s.stop, 2);
  assert.equal(s.phase, "platform");
});
