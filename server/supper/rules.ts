import {
  garnishes,
  pantryBins,
  stops,
  stoveGear,
  terminals,
  wishes,
} from "./menu.ts";
import type { Food, GuestKind, Scenery, Tactile, Ticket } from "./menu.ts";

import {
  applyTrolley,
  createTrolley,
  trolleyBrief,
  trolleyChoices,
  trolleyRounds,
} from "./trolley.ts";
import type { TrolleyState } from "./trolley.ts";

import {
  createPlating,
  normalizePlating,
  placeFood,
  platingDesigns,
  platingMoves,
} from "./plating.ts";
import type { PlatingState } from "./plating.ts";

export type Role = 0 | 1;
type Pair<T> = [T, T];
export type SupperPhase =
  "boarding" | "platform" | "service" | "crossing" | "toast" | "ending";
export type ControlKind =
  | "choice"
  | "press"
  | Tactile
  | "stamp"
  | "pass"
  | "ring"
  | "toast"
  | "dedicate"
  | "place";
export type SupperControl = {
  key: string;
  label: string;
  kind: ControlKind;
  detail?: string;
};
export type SupperAction = {
  id: string;
  revision: number;
  key: string;
  value?: number;
  text?: string;
};
export type Plate = {
  guest: string;
  dish: string;
  stars: number;
  arrangement?: PlatingState;
};
export type SupperView = {
  phase: SupperPhase;
  revision: number;
  stepKey: string;
  stop: number;
  stops: number;
  station: string;
  scenery: Scenery;
  course: number;
  courses: number;
  guest: string;
  guestKind: GuestKind;
  dish: string;
  food: Food;
  roleName: string;
  partnerRole: string;
  heading: string;
  instruction: string;
  partnerTask: string;
  note: string;
  story: string;
  feedback: string;
  controls: SupperControl[];
  score: number;
  best: number;
  served: number;
  progress: Pair<number>;
  ledger: Plate[];
  toast: string[];
};
type Work = {
  plating?: PlatingState;
  step: Pair<number>;
  called: Pair<boolean>;
  mistakes: Pair<number>;
  finesse: Pair<boolean>;
  handoff: number;
  bells: number;
  garnish: string;
  carried: Pair<boolean>;
};
// Devices and connection identity live in the transport. Every meaningful input here
// is durable, including half-finished bell patterns and a single raised serving tray.
export type SupperState = {
  schema: 1;
  version: number;
  phase: SupperPhase;
  stop: number;
  first: 0 | 1;
  slot: 0 | 1;
  selected: boolean;
  ready: Pair<boolean>;
  work: Work;
  trolley: TrolleyState;
  ledger: Plate[];
  receipt: boolean;
  toast: Pair<string>;
  feedback: Pair<string>;
  since: Pair<number>;
  seen: string[];
};
const freshWork = (): Work => ({
  step: [0, 0],
  called: [false, false],
  mistakes: [0, 0],
  finesse: [false, false],
  handoff: 0,
  bells: 0,
  garnish: "",
  carried: [false, false],
});
export function createState(): SupperState {
  return {
    schema: 1,
    version: 0,
    phase: "boarding",
    stop: 0,
    first: 0,
    slot: 0,
    selected: false,
    ready: [false, false],
    work: freshWork(),
    trolley: createTrolley(),
    ledger: [],
    receipt: false,
    toast: ["", ""],
    feedback: ["", ""],
    since: [0, 0],
    seen: [],
  };
}

const peer = (role: Role): Role => (role === 0 ? 1 : 0);
const kitchen = (s: SupperState): Role => (s.stop % 2 === 0 ? 0 : 1);
const ticketIndex = (s: SupperState): Role =>
  s.slot === 0 ? s.first : peer(s.first);
const current = (s: SupperState): Ticket =>
  stops[s.stop].tickets[ticketIndex(s)];
const servings = stops.reduce((n, stop) => n + stop.tickets.length, 0);
const bands = [
  ["Low", "High", "Low"],
  ["High", "Low", "High"],
];
export const hatchBellCode = (s: SupperState) => bands[ticketIndex(s)];
const label = (s: SupperState) => terminals[ticketIndex(s)];
const readyToPass = (s: SupperState) => s.work.step.every((n) => n === 2);

export const toastLimit = 96;
export function cleanToast(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1024) return null;
  const text = value
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(/[\p{Cc}\u200b\u202a-\u202e\u2066-\u2069]/gu, "")
    .trim();
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(text) || [...text].length > toastLimit)
    return null;
  return text;
}

type Command =
  | "board"
  | "table"
  | "depart"
  | "call"
  | "ingredient"
  | "stove"
  | "work"
  | "deliver"
  | "address"
  | "garnish"
  | "finish"
  | "bell"
  | "carry"
  | "next"
  | "wish"
  | "dedicate"
  | "trolley"
  | "place";
type Option = SupperControl & { command: Command; arg: string };
type Task = { heading: string; instruction: string; controls: Option[] };
function options(s: SupperState, role: Role) {
  return (
    command: Command,
    label: string,
    kind: ControlKind,
    arg = "",
    detail?: string,
  ): Option => ({
    key: [
      s.phase,
      s.stop,
      s.slot,
      s.phase === "service" ? ticketIndex(s) : "",
      role,
      command,
      arg,
    ].join("/"),
    label,
    kind,
    command,
    arg,
    ...(detail ? { detail } : {}),
  });
}

function candidates(
  correct: string,
  pool: string[],
  index: number,
  opening: boolean,
) {
  const at = pool.indexOf(correct);
  const count = opening ? 2 : 3;
  const labels = [
    correct,
    pool[(at + 1 + (index % 2)) % pool.length],
    pool[(at + 3 + (index % 2)) % pool.length],
  ].slice(0, count);
  const rotation = (index + at + 1) % labels.length;
  return [...labels.slice(rotation), ...labels.slice(0, rotation)];
}

export function activePlating(s: SupperState): PlatingState | null {
  if (
    s.phase !== "service" ||
    s.receipt ||
    s.work.handoff !== 2 ||
    s.work.carried.some(Boolean) ||
    (s.stop === 2 && s.work.bells < hatchBellCode(s).length)
  )
    return null;
  const board = normalizePlating(s.work.plating, current(s).food, kitchen(s));
  return board && !board.complete ? board : null;
}

function kitchenTask(s: SupperState, role: Role): Task {
  const other = peer(role);
  const w = s.work;
  const ticket = current(s);
  const pantry = kitchen(s) === role;
  const opt = options(s, role);
  if (s.receipt) {
    const last = s.ledger.at(-1)!;
    const lastTable = s.slot === 1;
    const next = lastTable
      ? s.stop === stops.length - 1
        ? "Set two places"
        : "Whistle for departure"
      : "Take the next ticket";
    return {
      heading: "Supper is served",
      instruction:
        last.stars === 3
          ? "A clean service with a sure hand at both stations."
          : "Another warm plate made it to the line.",
      controls: [opt("next", next, lastTable ? "ring" : "stamp")],
    };
  }
  if (w.step[role] === 0) {
    const answer = pantry ? ticket.pantry : ticket.stove;
    const heard = w.called[other] || w.mistakes[role] > 0;
    const intro = s.ledger.length === 0;
    const prompt = pantry ? "Choose the ingredient" : "Choose the cookware";
    const hint =
      intro || heard
        ? pantry
          ? "The order calls for " + answer.toLowerCase() + "."
          : "The recipe calls for the " + answer.toLowerCase() + "."
        : pantry
          ? "Your partner has the ingredient written on the recipe."
          : "Your partner took the cookware order at the hatch.";
    const pool = pantry ? pantryBins : stoveGear;
    return {
      heading: prompt,
      instruction: hint,
      controls: candidates(
        answer,
        pool,
        s.stop * 2 + ticketIndex(s),
        intro,
      ).map((text) =>
        opt(pantry ? "ingredient" : "stove", text, "choice", text),
      ),
    };
  }
  if (w.step[role] === 1) {
    const [kind, verb] = pantry ? ticket.prep : ticket.cook;
    return {
      heading: pantry ? "At the cutting board" : "Over the flame",
      instruction: verb + ".",
      controls: [opt("work", verb, kind)],
    };
  }
  if (!readyToPass(s)) {
    return {
      heading: pantry ? "The board is set" : "The stove is ready",
      instruction: "Your partner is finishing their station.",
      controls: [],
    };
  }
  if (w.handoff === 0) {
    if (!pantry)
      return {
        heading: "Ready at the pass",
        instruction:
          s.stop === 1
            ? "Call the parcel address across to the pantry."
            : "The pantry is preparing your handoff.",
        controls: [],
      };
    if (s.stop === 1) {
      const show = w.called[other] || w.mistakes[role] > 0;
      return {
        heading: "Route the supper parcel",
        instruction: show
          ? "The twine tag reads “" + label(s) + "”."
          : "Your partner can read the address tied to the blue twine.",
        controls: terminals.map((place) =>
          opt("address", place, "choice", place),
        ),
      };
    }
    if (s.stop === 3)
      return {
        heading: "Add a little of the journey",
        instruction:
          "Pick a gift from an earlier stop. Your choice goes on the menu.",
        controls: garnishes.map((g) => opt("garnish", g, "choice", g)),
      };
    return {
      heading: "Across the pass",
      instruction: "Slide the prepared ingredients across to the stove.",
      controls: [opt("deliver", "Slide the board", "pass")],
    };
  }
  if (w.handoff === 1) {
    if (pantry)
      return {
        heading: "At the serving hatch",
        instruction: "The stove is putting the finishing touch on the dish.",
        controls: [],
      };
    return {
      heading: "Finish the dish",
      instruction: ticket.finish[1] + ".",
      controls: [opt("finish", ticket.finish[1], ticket.finish[0])],
    };
  }
  if (s.stop === 2 && w.bells < hatchBellCode(s).length) {
    const sequence = hatchBellCode(s);
    if (pantry)
      return {
        heading: "Signal through the tunnel",
        instruction:
          "Read the hatch code to your partner, or pass it using the order call.",
        controls: [],
      };
    const show = w.called[other] || w.mistakes[role] > 0;
    return {
      heading: "Ring the hatch code",
      instruction:
        (show
          ? "The signal is " + sequence.join(" · ") + "."
          : "The pantry can read the signal plate.") +
        " Next bell " +
        (w.bells + 1) +
        " of " +
        sequence.length +
        ".",
      controls: ["Low", "High"].map((pitch) =>
        opt("bell", pitch + " bell", "ring", w.bells + "-" + pitch),
      ),
    };
  }
  const board = activePlating(s);
  if (board) {
    const design = platingDesigns[board.recipe];
    return {
      heading: design.name,
      instruction: design.request,
      controls: platingMoves(board, role).map(({ piece, cell }) =>
        opt(
          "place",
          cell < 0
            ? "Lift " + design.pieces[piece]
            : design.pieces[piece] + " · " + design.positions[cell].name,
          "place",
          piece + ":" + cell,
        ),
      ),
    };
  }
  if (w.carried[role])
    return {
      heading: "Holding your side",
      instruction:
        "Your partner can take the other end whenever they are ready.",
      controls: [],
    };
  const verb =
    s.stop === 1
      ? pantry
        ? "Tie the parcel"
        : "Stamp the tag"
      : s.stop === 3
        ? pantry
          ? "Lift the left handle"
          : "Lift the right handle"
        : pantry
          ? "Open the serving hatch"
          : "Slide the plate through";
  return {
    heading: s.stop === 3 ? "Carry it to the table" : "Send out supper",
    instruction:
      s.stop === 1
        ? "Seal and stamp the parcel together."
        : s.stop === 3
          ? "Each take a handle to bring the big platter to the table."
          : "One opens the hatch. One sends the plate.",
    controls: [opt("carry", verb, pantry ? "pass" : "stamp")],
  };
}

function task(s: SupperState, role: Role): Task {
  const opt = options(s, role);
  if (s.phase === "boarding")
    return {
      heading: s.ready[role] ? "Your apron is on" : "Welcome aboard",
      instruction: s.ready[role]
        ? "The car leaves when your partner boards."
        : "Punch your ticket to join the Thanksgiving dinner run.",
      controls: s.ready[role] ? [] : [opt("board", "Punch my ticket", "stamp")],
    };
  if (s.phase === "platform") {
    if (role === kitchen(s))
      return s.selected
        ? {
            heading: "First table chosen",
            instruction: "Your partner is releasing the dining car.",
            controls: [],
          }
        : {
            heading: "Who eats first?",
            instruction:
              "Choose the first table. Both guests get dinner before the train leaves.",
            controls: stops[s.stop].tickets.map((t, i) =>
              opt("table", t.guest + " · " + t.dish, "choice", String(i)),
            ),
          };
    return s.ready[role]
      ? {
          heading: "The bell has rung",
          instruction: "Your partner is choosing the first ticket.",
          controls: [],
        }
      : {
          heading: "Open the dining car",
          instruction:
            "Ring for service while your partner chooses the first table.",
          controls: [opt("depart", "Ring for service", "ring")],
        };
  }
  if (s.phase === "crossing") {
    const brief = trolleyBrief(s.trolley, role);
    return {
      heading: brief.heading,
      instruction: brief.incoming || brief.instruction,
      controls: trolleyChoices(s.trolley, role).map((choice) =>
        opt("trolley", choice.label, "press", choice.arg),
      ),
    };
  }
  if (s.phase === "toast")
    return {
      heading: "Two glasses left",
      instruction: s.toast[role]
        ? "Your glass is raised. Give your partner a moment to choose."
        : "Choose what you would like to raise a glass to.",
      controls: s.toast[role]
        ? []
        : [
            ...wishes.map((w) => opt("wish", w, "toast", w)),
            opt("dedicate", "Raise my glass", "dedicate"),
          ],
    };
  if (s.phase === "ending")
    return {
      heading: "The last two places",
      instruction:
        "Dinner is finally yours. Happy Thanksgiving, Harsha and Mingy.",
      controls: [],
    };
  const work = kitchenTask(s, role);
  // A transmitted order stays available to the other player as the ticket changes.
  if (
    !s.receipt &&
    !s.work.called[role] &&
    (s.work.step[peer(role)] === 0 ||
      (s.stop === 1 && role !== kitchen(s) && s.work.handoff === 0) ||
      (s.stop === 2 && role === kitchen(s) && s.work.bells < 3))
  ) {
    work.controls.push(
      opt(
        "call",
        "Call the order",
        "press",
        undefined,
        "Send your note to the other station",
      ),
    );
  }
  return work;
}

function note(s: SupperState, role: Role) {
  const t = current(s),
    pantry = role === kitchen(s);
  if (s.phase !== "service" || s.receipt) return "";
  if (
    s.stop === 1 &&
    !pantry &&
    s.work.handoff === 0 &&
    s.work.step[peer(role)] === 2
  )
    return "Blue twine tag for the pantry · " + label(s);
  if (s.stop === 2 && pantry && s.work.handoff === 2 && s.work.bells < 3)
    return "Hatch code for the stove · " + hatchBellCode(s).join(" · ");
  if (s.work.step[peer(role)] === 0)
    return pantry
      ? "Tell the stove · " + t.stove
      : "Tell the pantry · " + t.pantry;
  return "";
}

function fingerprint(s: SupperState, role: Role) {
  // Disjoint placements remain valid even as the other cook occupies a spot.
  // The reducer checks the destination and the cook's revision again on receipt.
  const board = activePlating(s);
  if (board) return "plating/" + board.recipe;
  return task(s, role)
    .controls.filter((c) => c.command !== "call")
    .map((c) => c.key)
    .join("|");
}
function progress(s: SupperState, r: Role) {
  if (s.phase === "boarding" || s.phase === "platform")
    return s.ready[r] ||
      (s.phase === "platform" && r === kitchen(s) && s.selected)
      ? 1
      : 0;
  if (s.phase === "crossing")
    return (
      (s.trolley.beat + Number(Boolean(s.trolley.locked[r]))) /
      (trolleyRounds.length + 1)
    );
  if (s.phase === "toast") return s.toast[r] ? 1 : 0;
  if (s.phase === "ending" || s.receipt || s.work.carried[r]) return 1;
  return Math.min(
    0.9,
    s.work.step[r] * 0.24 +
      s.work.handoff * 0.18 +
      (s.stop === 2 ? s.work.bells * 0.02 : 0),
  );
}
export function view(s: SupperState, role: Role): SupperView {
  const stop = stops[s.stop],
    ticket = current(s);
  const mine = task(s, role),
    other = task(s, peer(role));
  const title = (r: Role) =>
    s.phase === "crossing"
      ? r === 0
        ? "Trolley driver"
        : "Brake operator"
      : r === kitchen(s)
        ? "Pantry cook"
        : "Stove cook";
  const last = s.ledger.at(-1);
  const story =
    s.phase === "boarding"
      ? "Two aprons hang beside the stove. Out beyond the glass, someone is waving a supper tin."
      : s.phase === "platform"
        ? stop.arrival
        : s.phase === "crossing"
          ? (trolleyRounds[s.trolley.beat]?.story ??
            "The guard turns the recovered place card over.")
          : s.phase === "toast"
            ? "There are two empty chairs at the end of the table. The crew kept them for the cooks."
            : s.phase === "ending"
              ? "The conductor turns the old destination board by hand. For tonight, every track ends here."
              : s.receipt
                ? ticket.thanks +
                  (s.slot === 1 && s.stop < stops.length - 1
                    ? " The crew sends back " +
                      stop.keepsake +
                      " for your pantry."
                    : "")
                : ticket.request;
  return {
    phase: s.phase,
    revision: s.version,
    stepKey: [
      s.phase,
      s.stop,
      s.slot,
      role,
      s.work.step[role],
      mine.heading,
      mine.controls.find((c) => c.command !== "call")?.key ?? "",
    ].join("/"),
    stop: s.stop,
    stops: stops.length,
    station: stop.station,
    scenery: stop.scenery,
    course: Math.min(servings, s.stop * 2 + s.slot + 1),
    courses: servings,
    guest: ticket.guest,
    guestKind: ticket.kind,
    dish: s.receipt && last ? last.dish : ticket.dish,
    food: ticket.food,
    roleName: title(role),
    partnerRole: title(peer(role)),
    heading: mine.heading,
    instruction: mine.instruction,
    partnerTask: other.heading,
    note:
      s.phase === "crossing"
        ? trolleyBrief(s.trolley, role).clue
        : note(s, role),
    story,
    feedback: s.feedback[role],
    controls: mine.controls.map(
      ({ command: _c, arg: _a, ...control }) => control,
    ),
    score: s.ledger.reduce((total, p) => total + p.stars, 0),
    best: servings * 3,
    served: s.ledger.length,
    progress: [progress(s, 0), progress(s, 1)],
    ledger: s.ledger.map((p) => ({ ...p })),
    toast: [...s.toast],
  };
}

function beginService(s: SupperState) {
  s.phase = "service";
  s.receipt = false;
  s.work = freshWork();
  s.ready = [false, false];
  s.feedback = ["", ""];
}
function beginPlatform(s: SupperState) {
  s.phase = "platform";
  s.slot = 0;
  s.first = 0;
  s.selected = false;
  s.receipt = false;
  s.ready = [false, false];
  s.work = freshWork();
  s.feedback = ["", ""];
}
function refuseIngredient(s: SupperState, role: Role, explanation: string) {
  s.work.mistakes[role]++;
  s.feedback[role] = explanation;
}
function commit(
  s: SupperState,
  role: Role,
  op: Option,
  precision: number | undefined,
) {
  const w = s.work,
    t = current(s),
    result = (precision ?? 0) >= 0.7;
  s.feedback[role] = "";
  switch (op.command) {
    case "board":
      s.ready[role] = true;
      if (s.ready.every(Boolean)) beginPlatform(s);
      break;
    case "table":
      s.first = op.arg === "0" ? 0 : 1;
      s.selected = true;
      if (s.ready[peer(role)]) beginService(s);
      break;
    case "depart":
      s.ready[role] = true;
      if (s.selected) beginService(s);
      break;
    case "call":
      w.called[role] = true;
      s.feedback[role] = "Order passed to the other station.";
      break;
    case "ingredient":
    case "stove":
      if (op.arg === (op.command === "ingredient" ? t.pantry : t.stove)) {
        w.step[role] = 1;
        break;
      }
      refuseIngredient(s, role, "Check the handwritten order and try again.");
      break;
    case "work":
      w.step[role] = 2;
      w.finesse[role] ||= result;
      break;
    case "deliver":
      w.handoff = 1;
      break;
    case "address":
      if (op.arg === label(s)) {
        w.handoff = 1;
        break;
      }
      refuseIngredient(s, role, "That parcel belongs at the other watch post.");
      break;
    case "garnish":
      w.garnish = op.arg;
      w.handoff = 1;
      break;
    case "finish": {
      const board = createPlating(t.food, kitchen(s));
      if (board) w.plating = board;
      w.handoff = 2;
      w.finesse[role] ||= result;
      break;
    }
    case "place": {
      const [piece, cell] = op.arg.split(":").map(Number);
      const board = activePlating(s);
      if (board) w.plating = placeFood(board, role, { piece, cell });
      break;
    }
    case "bell":
      if (op.arg === w.bells + "-" + hatchBellCode(s)[w.bells]) {
        w.bells++;
        break;
      }
      refuseIngredient(s, role, "The hatch stayed shut. Try that note again.");
      break;
    case "carry":
      w.carried[role] = true;
      w.finesse[role] ||= result;
      if (w.carried.every(Boolean)) {
        s.ledger.push({
          guest: t.guest,
          ...(w.plating?.complete ? { arrangement: w.plating } : {}),
          dish: t.dish + (w.garnish ? " with " + w.garnish.toLowerCase() : ""),
          stars:
            1 +
            Number(w.mistakes.every((n) => n === 0)) +
            Number(w.finesse.every(Boolean)),
        });
        s.receipt = true;
        s.feedback = ["", ""];
      }
      break;
    case "next":
      if (s.slot === 0) {
        s.slot = 1;
        beginService(s);
      } else if (s.stop === 1) {
        s.phase = "crossing";
        s.receipt = false;
        s.trolley = createTrolley();
        s.feedback = ["", ""];
      } else if (s.stop + 1 < stops.length) {
        s.stop++;
        beginPlatform(s);
      } else {
        s.phase = "toast";
        s.receipt = false;
        s.ready = [false, false];
        s.feedback = ["", ""];
      }
      break;
    case "trolley":
      s.trolley = applyTrolley(s.trolley, role, op.arg);
      if (s.trolley.finished) {
        s.stop++;
        beginPlatform(s);
      }
      break;
    case "wish":
    case "dedicate":
      s.toast[role] = op.arg;
      if (s.toast.every(Boolean)) s.phase = "ending";
      break;
  }
}

export function reduce(
  state: SupperState,
  role: Role,
  action: SupperAction,
): SupperState {
  if (
    (role !== 0 && role !== 1) ||
    !action ||
    typeof action.id !== "string" ||
    !action.id.length ||
    action.id.length > 100 ||
    !Number.isSafeInteger(action.revision) ||
    action.revision < state.since[role] ||
    action.revision > state.version ||
    typeof action.key !== "string" ||
    action.key.length > 220 ||
    state.seen.includes(action.id) ||
    (action.value !== undefined &&
      (!Number.isFinite(action.value) || action.value < 0 || action.value > 1))
  )
    return state;
  const op = task(state, role).controls.find((c) => c.key === action.key);
  if (!op) return state;
  if (op.command === "dedicate") {
    const dedication = cleanToast(action.text);
    if (!dedication) return state;
    op.arg = dedication;
  } else if (action.text !== undefined) return state;
  const next = structuredClone(state);
  commit(next, role, op, action.value);
  next.version++;
  next.seen = [...state.seen.slice(-127), action.id];
  for (const r of [0, 1] as const) {
    if (r === role || fingerprint(state, r) !== fingerprint(next, r))
      next.since[r] = next.version;
  }
  return next;
}
