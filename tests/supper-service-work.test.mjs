import assert from "node:assert/strict";
import test from "node:test";
import {
  freshServiceWork,
  serviceEquipment,
  serviceMove,
} from "../src/supper/serviceWork.ts";

function move(job, role, parts, start = freshServiceWork()) {
  let state = start,
    result;
  for (const part of parts) {
    result = serviceMove(job, role, state, part);
    state = JSON.parse(JSON.stringify(result.work));
  }
  return result;
}

test("tickets require the printed seat and a parcel accepts either crossing order", () => {
  assert.equal(move("ticket", 1, ["seat-a"]).done, false);
  assert.equal(move("ticket", 1, ["seat-b"]).done, true);
  for (const first of ["left", "right"]) {
    const other = first === "left" ? "right" : "left";
    const half = move("knot", 0, [
      "tail-" + first,
      "eye-" + first,
      "eye-" + other,
    ]);
    assert.equal(half.done, false);
    assert.equal(half.work.tied, first === "left" ? 1 : 2);
    assert.equal(move("knot", 0, ["eye-" + first], half.work).done, false);
    assert.equal(
      move("knot", 0, ["tail-" + other, "eye-" + first], half.work).done,
      true,
    );
  }
});

test("hatches, ledges, linen, ink pads and ticket clips each require their own preparation", () => {
  const jobs = [
    ["hatch", "latch", "sash"],
    ["board", "source", "landing"],
    ["plate", "source", "landing"],
    ["docket", "clip", "next-slip"],
    ["stamp", "ink-pad", "parcel-tag"],
  ];
  for (const [job, prepare, finish] of jobs) {
    assert.equal(move(job, 0, [finish]).done, false);
    const first = move(job, 0, [prepare]);
    assert.equal(first.done, false);
    assert.equal(move(job, 0, [finish], first.work).done, true);
  }
  for (const side of ["left", "right"]) {
    const job = "lift-" + side,
      h = "handle-" + side;
    assert.equal(move(job, 1, [h]).done, false);
    const wrap = move(job, 1, ["cloth", h]);
    assert.equal(wrap.done, false);
    assert.equal(wrap.work.picked, "wrapped");
    const wrong = move(
      job,
      1,
      ["handle-" + (side === "left" ? "right" : "left")],
      wrap.work,
    );
    assert.equal(wrong.done, false);
    assert.deepEqual(wrong.work, wrap.work);
    assert.equal(move(job, 1, [h], wrap.work).done, true);
  }
});

test("service equipment follows rotating kitchen roles and the actual ticket", () => {
  const equipment = (seat, stop, cmd, guest = 0) =>
    serviceEquipment({
      key: ["service", stop, 0, guest, seat, cmd, ""].join("/"),
      kind: "stamp",
      label: "",
    });
  assert.equal(equipment(0, 0, "board").job, "ticket");
  assert.equal(equipment(1, 0, "next", 1).nextTicket.guest, "Nell");
  assert.equal(equipment(1, 0, "deliver").job, "board");
  for (const [stop, jobs] of [
    ["0", ["hatch", "plate"]],
    ["1", ["stamp", "knot"]],
    ["2", ["hatch", "plate"]],
    ["3", ["lift-right", "lift-left"]],
  ]) {
    assert.deepEqual(
      [0, 1].map((role) => equipment(role, stop, "carry").job),
      jobs,
    );
  }
  assert.equal(equipment(0, 1, "carry", 1).destination, "Gauge post");
});
