import test from "node:test";
import assert from "node:assert/strict";
import {
  freshCookingDraft,
  portionPlan,
  workPiece,
} from "../src/supper/kitchenWork.ts";
function cook(kind, food, finishing = false) {
  let draft = freshCookingDraft(food);
  let complete = false;
  return {
    move(part) {
      const before = JSON.stringify(draft);
      const result = workPiece(kind, food, finishing, draft, part);
      assert.equal(JSON.stringify(draft), before);
      // Simulate the persisted JSON frame after each successful manipulation.
      draft = JSON.parse(JSON.stringify(result.draft));
      complete = result.complete;
      return result;
    },
    get complete() {
      return complete;
    },
    get draft() {
      return draft;
    },
  };
}

test("three different seams cut the ingredient in any order without timing", () => {
  const cooktop = cook("chop", "soup");
  for (const part of ["cut-2", "cut-2", "cut-4", "cut-0"]) {
    cooktop.move(part);
    assert.equal(cooktop.complete, false);
  }
  assert.deepEqual(cooktop.draft.cuts, [2, 0]);
  assert.ok(cooktop.move("cut-1").complete);
});

test("dough edges are lifted and folded into the middle in layers", () => {
  const dough = cook("knead", "tart");
  assert.match(dough.move("center").hint, /Lift/);
  assert.match(dough.move("fold-2").hint, /next/);
  assert.equal(dough.draft.folds, 0);
  for (let i = 0; i < 3; i++) {
    dough.move("fold-" + i);
    assert.equal(dough.draft.folds, i);
    dough.move("center");
  }
  assert.ok(dough.complete);
});

test("the spoon must visit all four pockets in the recipe path", () => {
  const pan = cook("stir", "potatoes", true);
  pan.move("stir-2");
  assert.equal(pan.draft.stirs, 0);
  for (const part of ["stir-0", "stir-0", "stir-1", "stir-2", "stir-3"])
    pan.move(part);
  assert.ok(pan.complete);
});

test("each liquid recipe portions its own two vessels with finite measures", () => {
  for (const [food, finishing] of [
    ["soup", true],
    ["tart", true],
    ["roast", true],
    ["roast", false],
    ["pie", false],
    ["stuffing", false],
  ]) {
    const board = cook("pour", food, finishing),
      { goals } = portionPlan(food, finishing);
    assert.match(board.move("vessel-0").hint, /ladle/);
    for (let i = 0; i < 2; i++) {
      const exact = goals[i];
      while (board.draft.portions[i] < exact) {
        const left = exact - board.draft.portions[i];
        if (left === 1) {
          board.move("ladle-2");
          const rejected = board.move("vessel-" + i);
          assert.match(rejected.hint, /too big/);
          assert.equal(rejected.draft.portions[i], exact - 1);
        }
        board.move("ladle-" + Math.min(left, 2));
        board.move("vessel-" + i);
      }
    }
    assert.ok(board.complete);
    assert.deepEqual(board.draft.portions, goals);
  }
});

test("flipping uses the actual sides and the cook explicitly lifts a finished batch", () => {
  for (const food of ["roll", "pie", "beans", "stuffing"]) {
    const pan = cook("flip", food),
      gold = pan.draft.browned.findIndex(Boolean);
    assert.match(pan.move("lift").hint, /pale/);
    pan.move("piece-" + gold);
    assert.equal(pan.draft.browned[gold], false);
    for (let i = 0; i < 4; i++) pan.move("piece-" + i);
    assert.equal(pan.complete, false);
    assert.ok(pan.move("lift").complete);
  }
});
