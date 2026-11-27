import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import {
  ArrowDownToLine,
  Check,
  CookingPot,
  CornerDownRight,
  Hand,
  Soup,
} from "lucide-react";
import type { Food, Tactile } from "../../server/supper/menu";
import {
  chopIngredients,
  freshCookingDraft,
  portionPlan,
  workPiece,
} from "./kitchenWork";
import type { CookingDraft } from "./kitchenWork";
import { useWorkDraft } from "./useWorkDraft";
import "./kitchenBench.css";

const art = (name: string) => "/supper/workbench/" + name + ".webp";
const variables = (values: Record<string, string | number>) =>
  values as CSSProperties;
type BoardProps = {
  draft: CookingDraft;
  food: Food;
  finishing: boolean;
  disabled: boolean;
};
const pos = (x: number, y: number): CSSProperties => ({
  left: x + "%",
  top: y + "%",
});

function Chopping({ draft, food, disabled }: BoardProps) {
  const [sprite, name] = chopIngredients[food] ?? ["rosemary", "sprig"];
  const seams = [26, 50, 74];
  return (
    <div className="cook-cutting-surface">
      <div className="cook-cut-food" aria-hidden="true">
        {[0, ...seams].map((left, i) => {
          const right = seams[i] ?? 100;
          const shift =
            (draft.cuts.filter((c) => c < i).length -
              draft.cuts.filter((c) => c >= i).length) *
            2.8;
          return (
            <img
              key={left}
              src={art(sprite)}
              alt=""
              draggable={false}
              style={{
                clipPath: "inset(0 " + (100 - right) + "% 0 " + left + "%)",
                transform:
                  "translateX(" +
                  shift +
                  "%) rotate(" +
                  (i === 0 && draft.cuts.includes(0) ? -2 : 0) +
                  "deg)",
              }}
            />
          );
        })}
      </div>
      <div className="cook-cut-locations">
        {seams.map((left, i) => {
          const done = draft.cuts.includes(i);
          return (
            <button
              key={i}
              type="button"
              className="cook-seam"
              style={{ left: left + "%" }}
              data-done={done}
              disabled={disabled || done}
              data-work-part={"cut-" + i}
              aria-label={"Cut the " + name + " at seam " + (i + 1)}
            >
              <span aria-hidden="true">
                {done ? <Check size={14} /> : <ArrowDownToLine size={14} />}
              </span>
              <i />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const edges = [
  { name: "left", x: 20, y: 48, rotation: 90 },
  { name: "far", x: 50, y: 15, rotation: 180 },
  { name: "right", x: 80, y: 48, rotation: 270 },
];
function Dough({ draft, food, disabled }: BoardProps) {
  const edgeOrder =
    food === "roll" ? [0, 2, 1] : food === "tart" ? [1, 2, 0] : [0, 1, 2];
  return (
    <div className="cook-pastry-surface">
      <div className={"cook-dough cook-dough-" + food}>
        <img src={art("dough")} alt="" draggable={false} />
        <div className="cook-filling" />
        {edgeOrder.slice(0, draft.folds).map((side) => (
          <i className={"cook-folded-edge edge-" + side} key={side} />
        ))}
        <button
          type="button"
          className="cook-seal"
          disabled={disabled}
          aria-label="Press the folded edge into the center"
          data-work-part="center"
          data-ready={draft.selected !== null}
        >
          <Hand size={19} />
          <span>Press</span>
        </button>
        {edgeOrder.map((side, i) => {
          const edge = edges[side],
            done = i < draft.folds;
          return (
            <button
              key={i}
              type="button"
              className="cook-edge"
              style={pos(edge.x, edge.y)}
              disabled={disabled || done}
              data-done={done}
              data-next={i === draft.folds}
              data-work-part={"fold-" + i}
              aria-label={
                "Lift the " + edge.name + " dough edge, fold " + (i + 1)
              }
            >
              <span aria-hidden="true">
                {done ? <Check size={14} /> : i + 1}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Point = [number, number];
function stirPattern(food: Food, finishing: boolean): Point[] {
  if (finishing && food === "potatoes")
    return [
      [24, 60],
      [42, 26],
      [73, 35],
      [54, 68],
    ];
  if (food === "soup" || food === "beans")
    return [
      [66, 26],
      [30, 36],
      [36, 71],
      [70, 62],
    ];
  return [
    [31, 28],
    [72, 32],
    [68, 71],
    [30, 65],
  ];
}
function Mixing({ draft, food, disabled, finishing }: BoardProps) {
  const path = stirPattern(food, finishing);
  const swatch =
    food === "soup"
      ? "#d57e31"
      : food === "tart"
        ? "#b86321"
        : finishing
          ? "#e4bb78"
          : "#d69747";
  const fleck =
    food === "beans" ? "pepper" : food === "tart" ? "sugar" : "butter";
  return (
    <div className="cook-pan-surface">
      <div
        className={"cook-skillet cook-bowl cook-mixture-" + food}
        style={variables({ "--sauce": swatch, "--blended": draft.stirs / 4 })}
      >
        <div className="cook-swirl" aria-hidden="true" />
        {finishing && food === "potatoes" && (
          <img
            className="cook-whip"
            src={art("mash")}
            alt=""
            draggable={false}
          />
        )}
        <svg
          className="cook-stir-trail"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline points={path.map((p) => p.join(",")).join(" ")} />
        </svg>
        {path.map(([x, y], i) => {
          const done = i < draft.stirs,
            current = i === draft.stirs;
          return (
            <button
              type="button"
              key={i}
              disabled={disabled || done}
              style={pos(x, y)}
              className={"cook-stir-point cook-fleck-" + fleck}
              data-next={current}
              data-done={done}
              data-work-part={"stir-" + i}
              aria-label={"Stir through " + fleck + " pocket " + (i + 1)}
            >
              {done ? (
                <Check size={12} />
              ) : (
                <>
                  <i />
                  {current && <Soup size={15} />}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Pouring({ draft, food, finishing, disabled }: BoardProps) {
  const { liquid, cups, goals } = portionPlan(food, finishing);
  return (
    <div className="cook-pour-surface">
      <div className="cook-ladle-rack">
        {[1, 2].map((n) => (
          <button
            key={n}
            type="button"
            data-work-part={"ladle-" + n}
            className={"cook-ladle cook-ladle-" + n}
            aria-label={"Pick up the " + n + "-measure ladle"}
            aria-pressed={draft.selected === n}
            disabled={disabled}
          >
            <i aria-hidden="true" />
            <span>
              {n} {n === 1 ? "measure" : "measures"}
            </span>
          </button>
        ))}
      </div>
      <div className="cook-cups">
        {cups.map((name, i) => {
          const amount = draft.portions[i],
            full = amount === goals[i];
          return (
            <button
              type="button"
              key={name}
              className="cook-cup"
              disabled={disabled || full}
              data-work-part={"vessel-" + i}
              style={variables({
                "--level": (amount / goals[i]) * 88 + "%",
                "--stock":
                  food === "soup"
                    ? "#de8c48"
                    : food === "roast"
                      ? "#95592c"
                      : "#cf933b",
              })}
              data-goal={goals[i]}
              data-filled={amount}
              data-done={full}
              aria-label={
                "Pour " +
                liquid.toLowerCase() +
                " into " +
                name +
                ", " +
                amount +
                " of " +
                goals[i] +
                " measures"
              }
            >
              <i className="cook-enamel" aria-hidden="true">
                <b />
                <em>
                  {full ? <Check size={15} /> : amount + " / " + goals[i]}
                </em>
              </i>
              <span>{name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const piecePositions: Point[] = [
  [28, 26],
  [69, 27],
  [30, 70],
  [72, 68],
];
function Pan({ draft, food, disabled }: BoardProps) {
  const sprite =
    food === "beans"
      ? "beans"
      : food === "pie"
        ? "pie"
        : food === "stuffing"
          ? "stuffing"
          : "roll";
  return (
    <div className="cook-pan-surface">
      <div className="cook-skillet cook-fry-pan">
        {draft.browned.map((golden, i) => (
          <button
            key={i}
            type="button"
            className="cook-pan-piece"
            style={pos(...piecePositions[i])}
            data-work-part={"piece-" + i}
            data-side={golden ? "golden" : "pale"}
            disabled={disabled}
            aria-label={
              "Turn piece " +
              (i + 1) +
              ", " +
              (golden ? "golden" : "pale") +
              " side up"
            }
          >
            <img
              src={art(sprite)}
              draggable={false}
              alt=""
              key={String(golden)}
              style={
                { "--angle": [-8, 12, 9, -14][i] + "deg" } as CSSProperties
              }
            />
            <span>{golden ? "Golden" : "Pale"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const directions: Record<Tactile, string> = {
  chop: "Slice along all three marks. Drag down a seam or tap it to cut.",
  knead:
    "Fold the numbered edges into the center, in order. Drag an edge, or tap it and then press the center.",
  stir: "Guide the spoon through each fleck along the dotted path. Drag through them or tap the glowing fleck.",
  pour: "Pick a ladle, then pour into a vessel. Match the measures on both.",
  flip: "Turn the pale pieces golden. Leave the browned sides up, then lift the batch.",
};
const layouts: Record<Tactile, (props: BoardProps) => ReactNode> = {
  chop: Chopping,
  knead: Dough,
  stir: Mixing,
  pour: Pouring,
  flip: Pan,
};
const cueFor = (kind: Tactile) =>
  kind === "knead" ? "click" : kind === "flip" ? "pass" : kind;
function progress(kind: Tactile, d: CookingDraft) {
  switch (kind) {
    case "chop":
      return d.cuts.length;
    case "knead":
      return d.folds;
    case "stir":
      return d.stirs;
    case "pour":
      return d.portions[0] + d.portions[1];
    case "flip":
      return d.browned.filter(Boolean).length;
  }
}

type Drag = {
  id: number;
  source: string;
  x: number;
  y: number;
  moved: boolean;
  left: number;
  top: number;
  visited: string;
};
export default function KitchenBoard({
  kind,
  food,
  actionKey,
  label,
  draftKey,
  disabled,
  simple,
  onComplete,
}: {
  kind: Tactile;
  food: Food;
  actionKey: string;
  label: string;
  draftKey: string;
  disabled: boolean;
  simple: boolean;
  onComplete: (quality: number) => void;
}) {
  const [draft, save] = useWorkDraft(draftKey, () => freshCookingDraft(food));
  const current = useRef(draft);
  current.current = draft;
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [hint, setHint] = useState("");
  const [held, setHeld] = useState(false);
  const finishing = actionKey.includes("/finish/");
  function act(part: string) {
    if (disabled) return;
    const next = workPiece(kind, food, finishing, current.current, part);
    setHint(next.hint);
    if (next.complete) {
      onComplete(Math.max(0.5, 1 - next.draft.slips * 0.12));
      return;
    }
    if (next.draft === current.current) return;
    current.current = next.draft;
    save(next.draft);
    window.dispatchEvent(
      new CustomEvent("supper:cue", { detail: cueFor(kind) }),
    );
  }
  const partFrom = (el: EventTarget | null) =>
    el instanceof Element
      ? el.closest<HTMLButtonElement>("button[data-work-part]")?.dataset
          .workPart
      : "";
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    const source = partFrom(e.target);
    if (!source || !e.isPrimary || e.button !== 0 || disabled) return;
    suppressClick.current = false;
    const stage = e.currentTarget.getBoundingClientRect();
    drag.current = {
      id: e.pointerId,
      source,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      left: stage.left,
      top: stage.top,
      visited: source,
    };
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = drag.current;
    if (!g || e.pointerId !== g.id || disabled) return;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
      g.moved = true;
      setHeld(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      if (kind === "stir" || kind === "knead" || kind === "pour") act(g.source);
    }
    e.currentTarget.style.setProperty("--grip-x", e.clientX - g.left + "px");
    e.currentTarget.style.setProperty("--grip-y", e.clientY - g.top + "px");
    if (kind === "stir") {
      const next = partFrom(document.elementFromPoint(e.clientX, e.clientY));
      if (next && next !== g.visited) {
        g.visited = next;
        act(next);
      }
    }
  }
  function stopDrag() {
    drag.current = null;
    setHeld(false);
  }
  function pointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = drag.current;
    if (!g || e.pointerId !== g.id) return;
    // Touch browsers can retarget their synthetic click after React lays out
    // the updated food. Resolve the manipulation on the actual pointer release.
    suppressClick.current = true;
    if (!g.moved) {
      act(g.source);
    } else {
      const next = partFrom(document.elementFromPoint(e.clientX, e.clientY));
      if (kind === "chop" && Math.abs(e.clientY - g.y) > 10) act(g.source);
      else if (kind === "flip") act(g.source);
      else if (
        next &&
        next !== g.source &&
        (kind === "knead" || kind === "pour")
      )
        act(next);
    }
    stopDrag();
  }
  const Board = layouts[kind];
  return (
    <div
      className={"cook-bench cook-mode-" + kind}
      data-action-key={actionKey}
      data-action-kind={kind}
      data-work-count={progress(kind, draft)}
      role="group"
      aria-label={label}
    >
      <div
        className={"cook-stage" + (held ? " is-held" : "")}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={() => {
          suppressClick.current = true;
          stopDrag();
        }}
        onLostPointerCapture={(e) => {
          if (e.currentTarget === e.target) stopDrag();
        }}
        onClick={(e) => {
          if (suppressClick.current && e.detail !== 0) {
            suppressClick.current = false;
            return;
          }
          const part = partFrom(e.target);
          if (part) act(part);
        }}
      >
        <Board
          draft={draft}
          finishing={finishing}
          food={food}
          disabled={disabled}
        />
        {held && (
          <span className={"cook-grip cook-grip-" + kind} aria-hidden="true">
            <i />
          </span>
        )}
      </div>
      {kind === "flip" && (
        <button
          className="cook-lift"
          type="button"
          onClick={() => act("lift")}
          disabled={disabled}
          data-ready={draft.browned.every(Boolean)}
          data-work-part="lift"
        >
          <CookingPot size={16} /> Lift from the pan
        </button>
      )}
      <p className="cook-direction" aria-live="polite">
        {hint || directions[kind]}
      </p>
      {simple && (
        <button
          type="button"
          className="cook-help"
          data-work-part="assist"
          disabled={disabled}
          onClick={() => onComplete(0.85)}
        >
          <CornerDownRight size={14} /> Complete this step
        </button>
      )}
    </div>
  );
}
