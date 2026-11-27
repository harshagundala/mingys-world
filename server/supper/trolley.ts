type Seat = 0 | 1;
type Pair<T> = [T, T];
export type Lane = "left" | "middle" | "right";
type Gear = "bell" | "brake" | "catch";
export interface TrolleyState {
  beat: number;
  locked: Pair<string | null>;
  called: Pair<boolean>;
  // Each beat permits retries with the held position of the other cook intact.
  needsHint: Pair<boolean>;
  finished: boolean;
}
type Crossing = {
  name: string;
  story: string;
  lane: Lane;
  gear: Gear;
  laneClue: string;
  gearClue: string;
  payoff: string;
};
export const trolleyRounds: readonly Crossing[] = [
  {
    name: "The linen coach",
    story:
      "A little place card has blown through the connecting door. Take the parcel trolley after it.",
    lane: "right",
    gear: "brake",
    laneClue:
      "The laundry baskets block the middle and the left. The right runner is clear.",
    gearClue:
      "Loose linen trails over the rail. Ease the brake so the wheels can clear the hem.",
    payoff: "The sheet settles back into its basket. The little card sails on.",
  },
  {
    name: "The night mail",
    story:
      "In the sorting coach the place card catches on a bundle of letters. Its ribbon trails above the aisle.",
    lane: "middle",
    gear: "catch",
    laneClue: "The mail ribbon is swinging directly over the middle runner.",
    gearClue: "Unfold the brass mail catcher to hook the ribbon as you pass.",
    payoff:
      "The brass hook catches the ribbon. Two names are written inside the fold.",
  },
  {
    name: "The sleeping car",
    story:
      "A porter is pulling a folding screen across the vestibule. Two supper tins and an envelope must make it to the guard.",
    lane: "left",
    gear: "bell",
    laneClue: "The porter left a trolley-width opening along the left runner.",
    gearClue: "Give the handbell a single ring so the porter holds the screen.",
    payoff: "The guard waves you through and opens the missing place card.",
  },
];
export const createTrolley = (): TrolleyState => ({
  beat: 0,
  locked: [null, null],
  called: [false, false],
  needsHint: [false, false],
  finished: false,
});
export const trolleyLanes: ReadonlyArray<{ id: Lane; label: string }> = [
  { id: "left", label: "Left runner" },
  { id: "middle", label: "Middle runner" },
  { id: "right", label: "Right runner" },
];
export const trolleyGear: ReadonlyArray<{ id: Gear; label: string }> = [
  { id: "brake", label: "Ease the brake" },
  { id: "catch", label: "Raise mail catcher" },
  { id: "bell", label: "Ring handbell" },
];
export const crossingSignoff = ["Punch the card", "Tie the ribbon"] as const;

export function trolleyAnswer(t: TrolleyState, role: Seat) {
  if (t.finished || t.locked[role]) return null;
  const round = trolleyRounds[t.beat];
  const choice = round ? (role === 0 ? round.lane : round.gear) : "stamp";
  return t.beat + ":" + choice;
}

export function trolleyChoices(
  t: TrolleyState,
  role: Seat,
): { arg: string; label: string }[] {
  if (t.finished) return [];
  const round = trolleyRounds[t.beat];
  if (!round)
    return t.locked[role]
      ? []
      : [{ arg: t.beat + ":stamp", label: crossingSignoff[role] }];
  const actions = t.locked[role]
    ? []
    : (role === 0 ? trolleyLanes : trolleyGear).map((c) => ({
        arg: t.beat + ":" + c.id,
        label: c.label,
      }));
  if (!t.called[role])
    actions.push({ arg: t.beat + ":call", label: "Send my signal" });
  return actions;
}

export function trolleyBrief(t: TrolleyState, role: Seat) {
  const round = trolleyRounds[t.beat];
  if (!round)
    return {
      heading: "The missing place card",
      instruction:
        "The front reads “For the two on kitchen duty.” Punch the date and tie it to the supper tins.",
      clue: "",
      incoming: "",
    };
  const other = role === 0 ? 1 : 0;
  return {
    heading: round.name,
    instruction:
      role === 0
        ? "Set the trolley on the clear runner. Your partner can see the aisle ahead."
        : "Work the trolley gear. The driver can read the porter’s signal.",
    clue: role === 0 ? round.gearClue : round.laneClue,
    incoming:
      t.called[other] || t.needsHint[role]
        ? role === 0
          ? round.laneClue
          : round.gearClue
        : "",
  };
}

export function applyTrolley(
  t: TrolleyState,
  role: Seat,
  arg: string,
): TrolleyState {
  if (!trolleyChoices(t, role).some((choice) => choice.arg === arg)) return t;
  const choice = arg.slice(arg.indexOf(":") + 1);
  const next = structuredClone(t);
  if (choice === "call") {
    next.called[role] = true;
    return next;
  }
  next.locked[role] = choice;
  next.needsHint[role] = false;
  if (!next.locked.every(Boolean)) return next;
  const round = trolleyRounds[t.beat];
  if (!round) {
    next.finished = true;
    return next;
  }
  const right = [next.locked[0] === round.lane, next.locked[1] === round.gear];
  if (right.every(Boolean)) {
    next.beat++;
    next.locked = [null, null];
    next.called = [false, false];
    next.needsHint = [false, false];
  } else {
    for (const r of [0, 1] as const) {
      if (right[r]) continue;
      next.locked[r] = null;
      next.needsHint[r] = true;
    }
  }
  return next;
}
