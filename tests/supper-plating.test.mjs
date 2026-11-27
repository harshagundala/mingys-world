import test from "node:test";
import assert from "node:assert/strict";
import {
  activePlating,
  createState,
  reduce,
  view,
} from "../server/supper/rules.ts";
import {
  createPlating,
  normalizePlating,
  placeFood,
  platingDesigns,
  platingHint,
  platingMoves,
} from "../server/supper/plating.ts";

function stateAt(phase = "placed") {
  const state = createState();
  Object.assign(state, { phase: "service", stop: 1, slot: 0, first: 0 });
  Object.assign(state.work, { step: [2, 2], handoff: 2 });
  if (phase === "placed") state.work.plating = createPlating("pie", 1);
  return state;
}
let sequence = 0;
function move(s, role, piece, cell) {
  return {
    revision: s.version,
    id: "plating-regression-" + ++sequence,
    key: ["service", s.stop, s.slot, 0, role, "place", piece + ":" + cell].join(
      "/",
    ),
  };
}
test("both seats build a dish together, change their mind, and recover from a concurrent collision or refresh", () => {
  let s = stateAt();
  const stolen = move(s, 0, 0, 3),
    right = move(s, 0, 2, 3),
    left = move(s, 1, 0, 0),
    collision = move(s, 1, 0, 3);
  assert.strictEqual(reduce(s, 0, stolen), s);
  s = reduce(s, 0, right);
  assert.deepEqual(activePlating(s).cells, [null, null, 3, null]);
  assert.strictEqual(reduce(s, 1, collision), s);
  s = reduce(s, 1, left); // same base revision; destination remains free.
  assert.deepEqual(activePlating(s).cells, [0, null, 3, null]);
  assert.strictEqual(reduce(s, 1, left), s);
  const lifted = move(s, 1, 0, -1),
    late = move(s, 1, 1, 2);
  s = reduce(s, 1, lifted);
  assert.equal(activePlating(s).cells[0], null);
  assert.strictEqual(reduce(s, 1, late), s);
  s = reduce(s, 1, move(s, 1, 0, 2));
  s = JSON.parse(JSON.stringify(s));
  assert.deepEqual(activePlating(s).cells, [2, null, 3, null]);
  s = reduce(s, 1, move(s, 1, 1, 0));
  s = reduce(s, 0, move(s, 0, 3, 5));
  assert.equal(activePlating(s), null);
  assert.ok(s.work.plating.complete);
  assert.deepEqual(s.work.plating.cells, [2, 0, 3, 5]);
  for (const role of [0, 1]) {
    const c = view(s, role).controls.find((c) => c.key.includes("/carry/"));
    assert.ok(c);
    s = reduce(s, role, {
      revision: s.version,
      key: c.key,
      id: "carry" + role,
    });
  }
  assert.deepEqual(s.ledger[0].arrangement.cells, [2, 0, 3, 5]);
});
test("v1 saves that had already finished their last touch or lifted a handle resume at the serving hatch", () => {
  const s = stateAt("legacy");
  assert.equal(activePlating(s), null);
  assert(view(s, 0).controls.some((c) => c.key.includes("/carry/")));
  s.work.carried[1] = true;
  assert(view(s, 0).controls.some((c) => c.key.includes("/carry/")));
  const c = view(s, 0).controls.find((c) => c.key.includes("/carry/"));
  const receipt = reduce(s, 0, {
    revision: s.version,
    id: "existing-plate",
    key: c.key,
  });
  assert(receipt.receipt);
  assert.equal(receipt.ledger[0].arrangement, undefined);
  assert.equal(activePlating(receipt), null);
  assert(view(receipt, 0).controls.some((c) => c.key.includes("/next/")));
});
test("a qualifying dish opens the board when it reaches its finish; malformed partial boards retain validated placements", () => {
  const s = stateAt("legacy");
  s.work.handoff = 1;
  const finish = view(s, 0).controls[0];
  const next = reduce(s, 0, {
    revision: s.version,
    id: "finish-legacy",
    key: finish.key,
  });
  assert.equal(activePlating(next).recipe, "pie");
  const invalid = normalizePlating(
    { recipe: "pie", cells: [2, 2, 90, 5], complete: true, pantry: 0 },
    "pie",
    1,
  );
  assert.deepEqual(invalid.cells, [2, null, null, 5]);
  assert.equal(invalid.complete, false);
  assert.equal(invalid.pantry, 1);
  assert.equal(normalizePlating(undefined, "pie", 1), undefined);
  assert.equal(normalizePlating({}, "roll", 1), undefined);
});
test("every artistically valid arrangement completes; either seat can finish first and every reachable placement has a way out", () => {
  for (const recipe of ["pie", "stuffing", "tart"]) {
    const d = platingDesigns[recipe],
      empty = createPlating(recipe, 0);
    for (const solution of d.layouts) {
      let b = empty;
      for (const i of [3, 2, 1, 0])
        b = placeFood(b, i < 2 ? 0 : 1, { piece: i, cell: solution[i] });
      assert.ok(b.complete);
      assert.deepEqual(platingMoves(b, 0), []);
    }
    const cells = [null, ...d.positions.map((_, i) => i)];
    for (const a of cells)
      for (const b of cells)
        for (const c of cells)
          for (const e of cells) {
            const positions = [a, b, c, e],
              used = positions.filter((n) => n !== null);
            if (new Set(used).size < used.length) continue;
            let layout = normalizePlating(
                { recipe, cells: positions },
                recipe,
                0,
              ),
              attempts = 0;
            while (!layout.complete && attempts++ < 12) {
              const role = platingHint(layout, 0) ? 0 : 1,
                best = platingHint(layout, role);
              assert(best);
              layout = placeFood(layout, role, best);
            }
            assert(
              layout.complete,
              "stuck " + recipe + " " + JSON.stringify(positions),
            );
          }
  }
});
