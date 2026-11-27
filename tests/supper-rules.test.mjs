import test from "node:test";
import assert from "node:assert/strict";
import {
  activePlating,
  createState,
  reduce,
  view,
} from "../server/supper/rules.ts";
import { stops, terminals, garnishes, wishes } from "../server/supper/menu.ts";

import { trolleyAnswer } from "../server/supper/trolley.ts";
import { platingHint } from "../server/supper/plating.ts";

let nonce = 0;
function packet(state, role, label, value) {
  const own = view(state, role);
  const control = own.controls.find((c) => c.label === label);
  assert.ok(
    control,
    `Role ${role}: "${label}" missing from "${own.heading}" (${own.controls.map((c) => c.label).join(", ")})`,
  );
  return {
    id: "test-" + ++nonce,
    revision: own.revision,
    key: control.key,
    ...(value === undefined ? {} : { value }),
  };
}
function apply(s, r, a) {
  const before = JSON.stringify(s);
  const next = reduce(s, r, a);
  assert.equal(JSON.stringify(s), before, "reducer must not mutate input");
  assert.equal(next.version, s.version + 1);
  assert.deepEqual(reduce(next, r, a), next, "lost ACK must be safe");
  return JSON.parse(JSON.stringify(next));
}
function play(s, r, name, value = 0.9) {
  return apply(s, r, packet(s, r, name, value));
}
function simultaneous(s, label0, label1, first = 0) {
  const a = [packet(s, 0, label0, 0.91), packet(s, 1, label1, 0.88)];
  return apply(apply(s, first, a[first]), 1 - first, a[1 - first]);
}
function board() {
  let s = createState();
  s = simultaneous(s, "Punch my ticket", "Punch my ticket");
  assert.equal(s.phase, "platform");
  return s;
}
function chooseTable(s, firstIndex, dispatchFirst) {
  const p = s.stop % 2,
    t = stops[s.stop].tickets[firstIndex];
  const buttons =
    p === 0
      ? [t.guest + " · " + t.dish, "Ring for service"]
      : ["Ring for service", t.guest + " · " + t.dish];
  const output = simultaneous(s, ...buttons, dispatchFirst);
  assert.equal(output.phase, "service");
  return output;
}
function tray(s) {
  const p = s.stop % 2,
    c = 1 - p,
    index = s.slot === 0 ? s.first : 1 - s.first;
  const t = stops[s.stop].tickets[index];
  // Each player can send the other half of the recipe without a microphone.
  s = simultaneous(s, "Call the order", "Call the order");
  assert.ok(view(s, p).instruction.includes(t.pantry.toLowerCase()));
  assert.ok(view(s, c).instruction.includes(t.stove.toLowerCase()));
  s = simultaneous(s, ...(p === 0 ? [t.pantry, t.stove] : [t.stove, t.pantry]));
  s = simultaneous(
    s,
    ...(p === 0 ? [t.prep[1], t.cook[1]] : [t.cook[1], t.prep[1]]),
    c,
  );
  if (s.stop === 1) {
    assert.ok(view(s, p).instruction.includes(terminals[index]));
    s = play(s, p, terminals[index]);
  } else if (s.stop === 3) s = play(s, p, garnishes[index]);
  else s = play(s, p, "Slide the board");
  s = play(s, c, t.finish[1]);
  if (s.stop === 2) {
    for (const pitch of index === 0
      ? ["Low", "High", "Low"]
      : ["High", "Low", "High"]) {
      assert.ok(view(s, p).note.includes(pitch));
      s = play(s, c, pitch + " bell");
    }
  }
  while (activePlating(s)) {
    const board = activePlating(s);
    const controls = [0, 1].map((role) => {
      const move = platingHint(board, role);
      return (
        move &&
        view(s, role).controls.find((c) =>
          c.key.endsWith("/place/" + move.piece + ":" + move.cell),
        )
      );
    });
    assert.ok(controls[0] && controls[1], "both chefs build the plate");
    s = simultaneous(s, controls[0].label, controls[1].label, c);
  }
  const carries = [0, 1].map(
    (r) =>
      view(s, r).controls.find(
        (item) => item.kind === "pass" || item.kind === "stamp",
      ).label,
  );
  s = simultaneous(s, ...carries, c);
  assert.equal(s.receipt, true);
  assert.equal(s.ledger.at(-1).guest, t.guest);
  assert.equal(s.ledger.at(-1).stars, 3);
  return s;
}

test("complete Thanksgiving run survives a reload at every decision and every choice of first table", () => {
  for (let orderMask = 0; orderMask < 16; orderMask++) {
    let s = board();
    for (let station = 0; station < 4; station++) {
      const first = (orderMask >> station) & 1;
      if (station === 2) {
        assert.equal(s.phase, "crossing");
        assert.equal(s.ledger.length, 4);
        for (let beat = 0; beat < 4; beat++) {
          const labels = [0, 1].map(
            (role) =>
              view(s, role).controls.find((c) =>
                c.key.endsWith("/" + trolleyAnswer(s.trolley, role)),
              ).label,
          );
          s = simultaneous(s, ...labels, beat % 2);
        }
        assert.equal(s.trolley.finished, true);
        assert.equal(s.phase, "platform");
      }
      s = chooseTable(s, first, (orderMask >> ((station + 1) % 4)) & 1);
      for (let n = 0; n < 2; n++) {
        s = tray(s);
        assert.equal(s.ledger.length, station * 2 + n + 1);
        assert.ok(
          view(s, 0).story.startsWith(
            stops[station].tickets[n === 0 ? first : 1 - first].thanks,
          ),
        );
        if (n === 1 && station < 3)
          assert.ok(view(s, 0).story.includes(stops[station].keepsake));
        // If both people ring for the next table, only turn the receipt once.
        const next = view(s, 0).controls[0].label;
        const a0 = packet(s, 0, next),
          a1 = packet(s, 1, next);
        s = apply(s, 0, a0);
        assert.strictEqual(reduce(s, 1, a1), s);
      }
    }
    assert.equal(s.phase, "toast");
    s = simultaneous(s, wishes[0], wishes[3], orderMask % 2);
    assert.equal(s.phase, "ending");
    for (const r of [0, 1]) {
      const end = view(s, r);
      assert.deepEqual(end.toast, [wishes[0], wishes[3]]);
      assert.equal(end.score, 24);
      assert.equal(end.best, 24);
      assert.equal(end.served, 8);
      assert.equal(end.controls.length, 0);
      assert.equal(new Set(end.ledger.map((x) => x.guest)).size, 8);
      assert.equal(
        end.ledger.filter((x) => x.dish.includes(" with ")).length,
        2,
      );
    }
  }
});

test("other-seat controls, forged choices, stale same-seat inputs and invalid precision are rejected", () => {
  const s = chooseTable(board(), 0, 0);
  const a = packet(s, 0, "Apple butter"),
    another = packet(s, 0, "Call the order"),
    b = packet(s, 1, "Butter skillet");
  for (const bad of [
    null,
    { ...a, revision: -1 },
    { ...a, revision: NaN },
    { ...a, revision: s.version + 1 },
    { ...a, key: "free-plate" },
    { ...a, id: "" },
    { ...a, value: NaN },
    { ...a, value: Infinity },
    { ...a, value: 1.1 },
  ]) {
    assert.strictEqual(reduce(s, 0, bad), s);
  }
  assert.strictEqual(reduce(s, 2, a), s);
  assert.strictEqual(reduce(s, 1, a), s);
  const changed = apply(s, 0, a);
  assert.strictEqual(reduce(changed, 0, another), changed);
  assert.equal(
    apply(changed, 1, b).work.step[1],
    1,
    "unrelated chef action stays valid",
  );
});

test("either player can go first and the serving hatch waits for the second hand after a refresh", () => {
  const s = chooseTable(board(), 1, 0);
  const t = stops[0].tickets[1];
  let game = play(s, 0, t.pantry);
  const active = view(game, 0).stepKey;
  game = play(game, 1, t.stove);
  assert.equal(
    view(game, 0).stepKey,
    active,
    "peer choosing cookware should not reset the chopping gesture",
  );
  game = play(game, 0, t.prep[1]);
  game = play(game, 1, t.cook[1]);
  game = play(game, 0, "Slide the board");
  game = play(game, 1, t.finish[1]);
  game = play(game, 1, "Slide the plate through");
  assert.equal(game.ledger.length, 0);
  game = JSON.parse(JSON.stringify(game));
  assert.equal(view(game, 1).controls.length, 0);
  game = play(game, 0, "Open the serving hatch");
  assert.equal(game.ledger.length, 1);
});

test("an incorrect answer gives a specific recovery cue, keeps the order and still awards a plate", () => {
  let s = chooseTable(board(), 0, 0);
  const incorrect = view(s, 0).controls.find(
    (c) => c.kind === "choice" && c.label !== "Apple butter",
  ).label;
  s = play(s, 0, incorrect);
  assert.match(view(s, 0).instruction, /apple butter/i);
  assert.equal(s.work.mistakes[0], 1);
  assert.equal(s.work.step[0], 0);
  const t = stops[0].tickets[0];
  s = play(s, 0, t.pantry);
  s = play(s, 1, t.stove);
  s = play(s, 0, t.prep[1], 0);
  s = play(s, 1, t.cook[1], 0);
  s = play(s, 0, "Slide the board");
  s = play(s, 1, t.finish[1], 0);
  s = play(s, 0, "Open the serving hatch", 0);
  s = play(s, 1, "Slide the plate through", 0);
  assert.equal(s.ledger.at(-1).stars, 1);
});

test("a personal dedication is optional, normalized, bounded, and survives as written on the saved menu", () => {
  const s = { ...createState(), phase: "toast", stop: 3, slot: 1 };
  const msg = packet(s, 0, "Raise my glass");
  for (const bad of [null, 3, " ", "🌽".repeat(97), "\u200B\u202E", {}]) {
    assert.strictEqual(reduce(s, 0, { ...msg, text: bad }), s);
  }
  const typed = "  Cheers  to Cafe\u0301,  ありがとう 🌽\n and     you!  ";
  let a = apply(s, 0, { ...msg, text: typed });
  assert.equal(a.phase, "toast");
  assert.equal(a.toast[0], "Cheers to Café, ありがとう 🌽 and you!");
  assert.deepEqual(view(a, 0).controls, []);
  a = play(a, 1, wishes[1]);
  assert.equal(a.phase, "ending");
  assert.deepEqual(view(a, 1).toast, [a.toast[0], wishes[1]]);
  const max = apply(s, 0, { ...msg, text: "🌽".repeat(96) });
  assert.equal([...max.toast[0]].length, 96);
});
