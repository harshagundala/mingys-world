import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { stops, terminals, garnishes, wishes } from "../server/supper/menu.ts";
import { activePlating, view } from "../server/supper/rules.ts";
import { platingHint } from "../server/supper/plating.ts";
import { trolleyAnswer } from "../server/supper/trolley.ts";
import { redis } from "../server/store.ts";
const origin = process.argv[2] || "http://127.0.0.1:5173";
const appleEngine = process.argv[3] === "webkit";
const local = origin.startsWith("http://127.0.0.1:"),
  tag = (local ? "local" : "live") + (appleEngine ? "-webkit" : "");
const room = "qa-thanksgiving-" + randomUUID(),
  target = origin + "/gravy-train#room=" + room;
const prefix = process.env.SUPPER_WORLD_KEY || "mingy:supper:v1";
await fs.mkdir("output", { recursive: true });
const browser = appleEngine
  ? await webkit.launch({ headless: true })
  : await chromium.launch({
      channel: "chrome",
      headless: true,
      args: [
        "--mute-audio",
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
      ],
    });
const trace = {
  room,
  tag,
  refreshes: 0,
  courses: [],
  phases: [],
  width: [],
  actions: 0,
  techniques: [],
  services: [],
  sharedBoards: [],
  partialDraft: false,
  parcelRestored: false,
  platterRestored: false,
  platterRepositioned: false,
  sharedPlacements: [0, 0],
  errors: [],
  screens: [],
};
const pages = [],
  guests = [],
  states = [],
  sockets = [];
let savedDownload = "";
const nap = (n) => new Promise((r) => setTimeout(r, n));
async function until(fun, label) {
  for (let n = 0; n < 180; n++) {
    if (await fun()) return;
    await nap(100);
  }
  throw Error(
    "Timeout " +
      label +
      ": " +
      JSON.stringify(
        states.map((s) => [s?.phase, s?.version, s?.stop, s?.slot]),
      ),
  );
}
async function shot(page, key) {
  await page.screenshot({
    path: "output/supper-" + tag + "-" + key + ".png",
    animations: "disabled",
  });
  const width = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
  ]);
  assert.ok(
    width[0] <= width[1] + 1,
    "horizontal overflow on " + key + " " + width,
  );
  trace.screens.push(key);
}
const workKinds = new Set(["chop", "knead", "stir", "pour", "flip"]);
function toolFor(page, control) {
  return page
    .locator("[data-action-key=" + JSON.stringify(control.key) + "]")
    .first();
}

async function usePart(r, target, keyboard = false) {
  if (keyboard) {
    await target.focus();
    await target.press("Space");
  } else if (r === 1) {
    await target.tap();
  } else {
    await target.click();
  }
}

// Pointer capture and touch alternatives matter on trackpads. Send an actual
// mouse path through the board, allowing the DOM to perform its own hit tests.
async function tracePath(page, targets) {
  await targets[0].scrollIntoViewIfNeeded();
  const centers = await Promise.all(
    targets.map(async (target) => {
      const box = await target.boundingBox();
      assert.ok(box, "Visible gesture target");
      return [box.x + box.width / 2, box.y + box.height / 2];
    }),
  );
  await page.mouse.move(...centers[0]);
  await page.mouse.down();
  try {
    for (const [x, y] of centers.slice(1))
      await page.mouse.move(x, y, { steps: 12 });
  } finally {
    await page.mouse.up();
  }
}

async function restoreSeat(r) {
  const version = states[r].version;
  sockets[r] = null;
  states[r] = null;
  await pages[r].reload();
  await until(() => states[r]?.version >= version, "restore seat " + r);
  trace.refreshes++;
}

async function cook(r, control) {
  const page = pages[r],
    board = toolFor(page, control);
  const part = (id) => board.locator('[data-work-part="' + id + '"]');
  const first = !trace.techniques.includes(control.kind);
  await board.waitFor();
  assert.equal(await board.locator(".gt-needle,.gt-instrument-bar").count(), 0);
  if (first) {
    trace.techniques.push(control.kind);
    await shot(page, "tool-" + control.kind);
  }
  switch (control.kind) {
    case "chop":
      for (let i = 0; i < 3; i++)
        await usePart(r, part("cut-" + i), r === 0 && i === 1);
      break;
    case "knead":
      for (let i = 0; i < 3; i++) {
        const fold = part("fold-" + i);
        if (i === 0 && r === 0) await tracePath(page, [fold, part("center")]);
        else {
          await usePart(r, fold);
          await usePart(r, part("center"));
        }
        if (i === 0 && !trace.partialDraft) {
          await until(
            () =>
              fold.getAttribute("data-done").then((done) => done === "true"),
            "first dough fold",
          );
          await restoreSeat(r);
          await until(
            () =>
              fold.getAttribute("data-done").then((done) => done === "true"),
            "fold survived refresh",
          );
          trace.partialDraft = true;
        }
      }
      break;
    case "stir": {
      const marks = [0, 1, 2, 3].map((i) => part("stir-" + i));
      if (r === 0) await tracePath(page, marks);
      else for (const mark of marks) await usePart(r, mark);
      break;
    }
    case "pour":
      for (let vessel = 0; vessel < 2; vessel++) {
        const target = part("vessel-" + vessel);
        const goal = Number(await target.getAttribute("data-goal"));
        assert.ok(
          Number.isInteger(goal) && goal > 0 && goal <= 12,
          "Marked portion",
        );
        let filled = Number(await target.getAttribute("data-filled"));
        while (filled < goal) {
          const amount = Math.min(2, goal - filled);
          await usePart(r, part("ladle-" + amount));
          await usePart(r, target);
          filled += amount;
          if (filled < goal || !vessel)
            await until(
              () =>
                target
                  .getAttribute("data-filled")
                  .then((v) => Number(v) === filled),
              "liquid arrives in marked vessel",
            );
        }
      }
      break;
    case "flip": {
      const pale = board.locator(
        '[data-work-part^="piece-"][data-side="pale"]',
      );
      const count = await pale.count();
      assert.ok(count > 0 && count <= 8, "food starts pale");
      for (let i = 0; i < count; i++) await usePart(r, pale.first());
      assert.equal(await pale.count(), 0, "each piece turned");
      await usePart(r, part("lift"));
      break;
    }
  }
}

async function serve(r, control) {
  const board = toolFor(pages[r], control),
    part = (id) => board.locator('[data-service-part="' + id + '"]');
  const kind = await board.getAttribute("data-service-kind");
  const steps = {
    ticket: [r ? "seat-b" : "seat-a"],
    docket: ["clip", "next-slip"],
    board: ["source", "landing"],
    plate: ["source", "landing"],
    hatch: ["latch", "sash"],
    knot: ["tail-left", "eye-right", "tail-right", "eye-left"],
    stamp: ["ink-pad", "parcel-tag"],
    "lift-left": ["cloth", "handle-left", "handle-left"],
    "lift-right": ["cloth", "handle-right", "handle-right"],
  };
  assert.ok(steps[kind], "Known service tool: " + kind);
  const fresh = !trace.services.includes(kind);
  if (fresh) trace.services.push(kind);
  if (fresh && ["ticket", "knot"].includes(kind))
    await shot(pages[r], "service-tool-" + kind);
  if (kind === "board" && r === 0)
    await tracePath(pages[r], steps[kind].map(part));
  else {
    for (const id of steps[kind]) {
      await usePart(r, part(id), kind === "ticket" && r === 0);
      if (kind === "knot" && id === "eye-right" && !trace.parcelRestored) {
        await until(
          () => part("tail-left").isDisabled(),
          "first thread is tied",
        );
        await restoreSeat(r);
        await part("tail-left").waitFor({ state: "attached" });
        assert.ok(
          await part("tail-left").isDisabled(),
          "rejoin retains the tied cord",
        );
        trace.parcelRestored = true;
      }
    }
  }
}

async function click(r, control) {
  const page = pages[r],
    button = toolFor(page, control);
  if (control.kind === "dedicate")
    await page
      .locator('textarea,input[type="text"]')
      .first()
      .fill("For every late train that brought us home.");
  if (workKinds.has(control.kind)) await cook(r, control);
  else if (control.kind === "pass" || control.kind === "stamp")
    await serve(r, control);
  else if (["ingredient", "stove"].includes(control.key.split("/").at(-2))) {
    const destination = page.locator("[data-provision-place]");
    assert.equal(await button.getAttribute("data-provision"), control.label);
    await usePart(r, button);
    await usePart(r, destination);
  } else await usePart(r, button);
  trace.actions++;
}
// A kitchen and a stove share one physical platter. Observe every move from
// the other seat before issuing the next one, including the reconnect path.
let correction = null;
async function place(state, board) {
  const choices = [0, 1].map((role) => platingHint(board, role));
  const placed = board.cells.filter((cell) => cell !== null).length;
  const preferred = placed % 2;
  const role =
    correction?.role ?? (choices[preferred] ? preferred : 1 - preferred);
  const move = correction?.move ?? choices[role];
  assert.ok(move, "incomplete shared platter can be finished");
  let cell = move.cell;
  const fixing = !!correction;
  if (!trace.platterRestored && !correction && placed === 0) {
    // One errant placement is recoverable on both screens after a reconnect.
    const alternate = view(state, role).controls.find(
      (c) =>
        c.key.includes("/place/" + move.piece + ":") &&
        !c.key.endsWith(":" + move.cell),
    );
    assert.ok(
      alternate,
      "the chef has creative freedom to rearrange the plate",
    );
    cell = Number(alternate.key.split(":").at(-1));
    correction = { role, move };
  }
  const page = pages[role];
  const pick = page.locator('[data-plating-piece="' + move.piece + '"]');
  const target = page.locator('[data-plating-cell="' + cell + '"]');
  if (!trace.sharedBoards.includes(board.recipe)) {
    trace.sharedBoards.push(board.recipe);
    await shot(page, "platter-" + board.recipe);
  }
  await usePart(role, pick);
  await usePart(role, target);
  await until(
    () =>
      states[0].version > state.version &&
      states[0].version === states[1].version,
    "shared placement " + move.piece + " in " + cell,
  );
  trace.actions++;
  trace.sharedPlacements[role]++;
  if (fixing) {
    trace.platterRepositioned = true;
    correction = null;
  }
  const observed = activePlating(states[1 - role]);
  if (observed && !observed.complete) {
    assert.equal(observed.cells[move.piece], cell);
    const remote = pages[1 - role].locator(
      '[data-plating-cell="' + cell + '"][data-occupant="' + move.piece + '"]',
    );
    await remote.first().waitFor();
    if (
      !trace.platterRestored &&
      observed.cells.filter((c) => c !== null).length === 1
    ) {
      const cells = [...observed.cells];
      await restoreSeat(1 - role);
      assert.deepEqual(
        activePlating(states[1 - role])?.cells,
        cells,
        "the other chef sees the same partially built platter after returning",
      );
      await remote.first().waitFor();
      trace.platterRestored = true;
    }
  }
}
function next(s, r) {
  const choices = view(s, r).controls;
  if (s.phase === "crossing") {
    const call = choices.find((c) => c.key.endsWith(":call"));
    if (call) return call;
    const answer = trolleyAnswer(s.trolley, r);
    return choices.find((c) => answer && c.key.endsWith("/" + answer));
  }
  if (s.phase === "toast")
    return r === 0
      ? choices.find((c) => c.kind === "dedicate")
      : choices.find((c) => c.label === wishes[3]);
  if (s.phase === "platform")
    return choices[
      r === s.stop % 2 && s.stop % 2 === 1 && choices.length > 1 ? 1 : 0
    ];
  const served = s.slot === 0 ? s.first : 1 - s.first,
    t = stops[s.stop].tickets[served];
  if (choices.some((c) => c.kind === "press"))
    return choices.find((c) => c.kind === "press");
  if (!choices.length) return;
  if (s.receipt) return r === 0 ? choices[0] : undefined;
  const command = choices[0].key.split("/").at(-2);
  if (command === "ingredient" || command === "stove") {
    const name = command === "ingredient" ? t.pantry : t.stove;
    if (s.stop === 0 && !s.slot && r === 0 && !s.work.mistakes[0])
      return choices.find((c) => c.label !== name);
    return choices.find((c) => c.label === name);
  }
  if (command === "address")
    return choices.find((c) => c.label === terminals[served]);
  if (command === "garnish")
    return choices.find((c) => c.label === garnishes[served]);
  if (command === "bell") {
    const pitch = (served === 0) === (s.work.bells % 2 === 0) ? "Low" : "High";
    return choices.find((c) => c.label === pitch + " bell");
  }
  return choices[0];
}
try {
  for (let r = 0; r < 2; r++) {
    const context = await browser.newContext({
      viewport: r ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      reducedMotion: r ? "reduce" : "no-preference",
      hasTouch: r === 1,
    });
    await context.addInitScript(() => {
      localStorage.setItem("supper-sound", "off");
      localStorage.setItem("supper-steady-hands", "off");
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    pages.push(page);
    guests.push(context);
    page.on("pageerror", (e) => trace.errors.push(String(e)));
    page.on("response", (response) => {
      if (response.status() >= 400 && new URL(response.url()).origin === origin)
        trace.errors.push(response.status() + " " + response.url());
    });
    page.on("websocket", (ws) => {
      if (!ws.url().includes("game=supper")) return;
      sockets[r] = ws;
      ws.on("framereceived", (frame) => {
        if (sockets[r] !== ws) return;
        let m;
        try {
          m = JSON.parse(String(frame.payload));
        } catch {
          return;
        }
        if (
          m.type === "welcome" ||
          (m.state && (!states[r] || m.state.version >= states[r].version))
        )
          states[r] = m.state;
      });
    });
  }
  await pages[0].goto(origin + "/");
  await pages[0].getByRole("link", { name: "Play The Gravy Train" }).waitFor();
  await shot(pages[0], "collection");
  for (const [r, p] of pages.entries()) {
    await p.goto(target);
    await p
      .getByRole("button", { name: r ? "Mingy" : "Harsha", exact: true })
      .click();
    await p.locator(".supper-landscape img").evaluate((img) => img.decode());
    await shot(p, "lobby-" + r);
    await p.getByRole("button", { name: "Board the train" }).click();
    await until(() => states[r], "welcome " + r);
  }
  const seen = new Set();
  let wifi = false;
  for (let step = 0; step < 150; step++) {
    await until(() => states[0]?.version === states[1]?.version, "converged");
    const state = states[0],
      before = state.version;
    const snap = state.phase + "-" + state.stop;
    if (!seen.has(snap)) {
      seen.add(snap);
      trace.phases.push(snap);
      await Promise.all(
        pages.map(async (p, r) => {
          await p
            .locator(
              state.phase === "crossing"
                ? ".trol"
                : '[data-phase="' + state.phase + '"]',
            )
            .waitFor();
          const width = await p.evaluate(() => [
            document.documentElement.scrollWidth,
            innerWidth,
          ]);
          trace.width.push([r, snap, ...width]);
          assert(
            width[0] <= width[1] + 1,
            "overflow " + r + " " + snap + " " + width,
          );
        }),
      );
      if (
        state.phase === "service" ||
        state.phase === "crossing" ||
        state.phase === "ending"
      )
        await shot(
          pages[state.phase === "service" && state.stop === 1 ? 1 : 0],
          snap,
        );
    }
    if (state.phase === "ending") break;
    if (state.phase === "crossing" && !wifi && state.trolley.beat === 1) {
      wifi = true;
      await guests[1].setOffline(true);
      await nap(600);
      await guests[1].setOffline(false);
      await restoreSeat(1);
      assert.equal(states[1].trolley.beat, 1);
    }
    const platter = activePlating(state);
    if (platter && !platter.complete) {
      await place(state, platter);
      continue;
    }
    const cmds = [next(state, 0), next(state, 1)];
    assert(cmds.some(Boolean), "No controls " + snap);
    await Promise.all(cmds.map((c, r) => (c ? click(r, c) : null)));
    await until(
      () =>
        states[0].version >= before + cmds.filter(Boolean).length &&
        states[0].version === states[1].version,
      "applied " + cmds.map((c) => c?.key),
    );
  }
  assert.ok(trace.partialDraft, "local partial work survives refresh");
  assert.ok(wifi, "trolley restored");
  assert.ok(trace.parcelRestored, "partial parcel knot survived refresh");
  assert.ok(
    trace.platterRepositioned,
    "misplaced item returned to a legal spot",
  );
  assert.ok(
    trace.platterRestored,
    "server-backed shared arrangement survives refresh",
  );
  assert.ok(
    trace.sharedPlacements.every((n) => n >= 3),
    "both chefs arranged the platters",
  );
  assert.deepEqual([...trace.sharedBoards].sort(), ["pie", "stuffing", "tart"]);
  assert.deepEqual([...trace.services].sort(), [
    "board",
    "docket",
    "hatch",
    "knot",
    "lift-left",
    "lift-right",
    "plate",
    "stamp",
    "ticket",
  ]);

  assert.deepEqual([...trace.techniques].sort(), [...workKinds].sort());
  assert.equal(states[0].phase, "ending");
  assert.deepEqual(states[0], states[1]);
  assert.equal(states[0].ledger.length, 8);
  trace.courses = states[0].ledger;
  assert(states[0].toast[0].includes("late train"));
  const download = pages[0].waitForEvent("download");
  await pages[0].getByRole("button", { name: "Save our supper menu" }).click();
  const d = await download;
  savedDownload = "output/supper-" + tag + "-souvenir.png";
  await d.saveAs(savedDownload);
  assert((await fs.stat(savedDownload)).size > 100000);
  await pages[0].getByRole("button", { name: "Start another trip" }).click();
  await pages[0].getByRole("button", { name: "Board the train" }).waitFor();
  assert(new URL(pages[0].url()).hash !== "#room=" + room);
  assert.deepEqual(trace.errors, []);
  console.log(
    JSON.stringify({
      room,
      tag,
      actions: trace.actions,
      phases: trace.phases,
      refreshes: trace.refreshes,
      served: trace.courses.length,
      techniques: trace.techniques,
      services: trace.services,
      sharedBoards: trace.sharedBoards,
      download: savedDownload,
      errors: trace.errors,
    }),
  );
} catch (e) {
  for (const [r, p] of pages.entries()) {
    console.error(
      "screen",
      r,
      (
        await p
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 1300),
    );
    await shot(p, "failed-" + r).catch(() => {});
  }
  throw e;
} finally {
  await browser.close();
  await nap(800);
  const base = prefix + ":" + room;
  const keys = [base, base + ":owners", base + ":seat:0", base + ":seat:1"];
  await redis.del(...keys);
  assert.equal(await redis.exists(...keys), 0);
  redis.disconnect();
  await fs.writeFile(
    "output/supper-" + tag + "-ui.json",
    JSON.stringify(trace, null, 2),
  );
}
