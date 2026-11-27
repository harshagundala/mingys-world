import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { stops, terminals, garnishes, wishes } from "../server/supper/menu.ts";
import { view } from "../server/supper/rules.ts";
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
  trace.screens.push(key);
}
async function click(r, control) {
  const page = pages[r],
    btn = page
      .locator("[data-action-key=" + JSON.stringify(control.key) + "]")
      .first();
  if (control.kind === "dedicate")
    await page
      .locator('textarea,input[type="text"]')
      .first()
      .fill("For every late train that brought us home.");
  if (r === 1 && control.kind === "stamp") {
    await btn.focus();
    await page.keyboard.press("Space");
  } else if (
    ["pour", "stir", "knead"].includes(control.kind) &&
    r === 0 &&
    (await btn.getAttribute("class").then((c) => c?.includes("grip")))
  ) {
    await btn.scrollIntoViewIfNeeded();
    const box = await btn.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await nap(650);
    await page.mouse.up();
  } else await btn.click();
  trace.actions++;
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
    });
    await context.addInitScript(() =>
      localStorage.setItem("supper-sound", "off"),
    );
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
  let refreshed = false,
    wifi = false;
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
    if (
      state.phase === "service" &&
      state.stop === 0 &&
      state.slot === 0 &&
      state.work.step[0] === 2 &&
      !refreshed
    ) {
      refreshed = true;
      trace.refreshes++;
      states[0] = null;
      await pages[0].reload();
      await until(
        () => states[0]?.version >= before,
        "mid-plate automatic rejoin",
      );
      assert.equal(states[0].work.step[0], 2);
    }
    if (state.phase === "crossing" && !wifi && state.trolley.beat === 1) {
      wifi = true;
      await guests[1].setOffline(true);
      await nap(600);
      await guests[1].setOffline(false);
      states[1] = null;
      await pages[1].reload();
      await until(() => states[1]?.version >= before, "mid-trolley rejoin");
      trace.refreshes++;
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
