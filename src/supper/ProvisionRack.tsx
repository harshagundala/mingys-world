import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import { CornerDownLeft, Flame, HandPlatter } from "lucide-react";
import { pantryBins, stoveGear } from "../../server/supper/menu";
import type { SupperControl } from "../../server/supper/rules";
import { useWorkDraft } from "./useWorkDraft";
import "./provisions.css";

const objects = [...pantryBins, ...stoveGear];
const descriptions = [
  "Apples cooked down until the spoon stands up.",
  "Fresh green snips from the station garden.",
  "The fragrant outer curl of a winter orange.",
  "A peppery root with a bright yellow centre.",
  "Crack the glossy shells to find the sweet kernels.",
  "Dark amber syrup from the sugar house.",
  "A pine-scented sprig from the window box.",
  "Sweet bark, rolled into little quills.",
  "Shallow iron with a long handle for tossing.",
  "A curved copper belly and a narrow spout.",
  "Flat, porous stone that holds an oven’s heat.",
  "Tall sides leave room for a bubbling stock.",
  "Low iron ridges leave a crisp sear.",
  "A heavy braising pot with a close-fitting lid.",
];
export function isProvision(control: SupperControl) {
  return control.kind === "choice" && objects.includes(control.label);
}

type Props = {
  choices: SupperControl[];
  disabled: boolean;
  draftKey: string;
  onChoose: (c: SupperControl) => void;
};
export default function ProvisionRack({
  choices,
  disabled,
  draftKey,
  onChoose,
}: Props) {
  const [picked, setPicked] = useWorkDraft<string>(draftKey, () => "");
  const selected = choices.find((c) => c.label === picked);
  const [above, setAbove] = useState(false);
  const landing = useRef<HTMLButtonElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    id: number;
    owner: HTMLButtonElement;
    moved: boolean;
  } | null>(null);
  const blockClick = useRef(false);
  const kettle = stoveGear.includes(choices[0].label);
  const Destination = kettle ? Flame : HandPlatter;
  function sprite(label: string): CSSProperties {
    const index = objects.indexOf(label);
    return {
      backgroundPosition:
        ((index % 4) * 100) / 3 +
        "% " +
        (Math.floor(index / 4) * 100) / 3 +
        "%",
    };
  }
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (disabled || !e.isPrimary || e.button !== 0) return;
    blockClick.current = false;
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      owner: e.currentTarget,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function isOver(x: number, y: number) {
    const r = landing.current?.getBoundingClientRect();
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }
  function move(e: PointerEvent<HTMLButtonElement>, c: SupperControl) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const x = e.clientX - d.x,
      y = e.clientY - d.y;
    if (!d.moved && Math.hypot(x, y) < 7) return;
    if (!d.moved) {
      d.moved = true;
      d.owner.classList.add("is-lifted");
      setPicked(c.label);
    }
    d.owner.style.setProperty("--lift-x", x + "px");
    d.owner.style.setProperty("--lift-y", y + "px");
    setAbove(isOver(e.clientX, e.clientY));
  }
  function release() {
    const d = drag.current;
    if (!d) return;
    d.owner.classList.remove("is-lifted");
    d.owner.style.removeProperty("--lift-x");
    d.owner.style.removeProperty("--lift-y");
    drag.current = null;
    setAbove(false);
  }
  function place(c: SupperControl) {
    if (disabled) return;
    setPicked("");
    onChoose(c);
  }
  return (
    <div className="provision-rack">
      <div
        className="provision-shelf"
        aria-label={kettle ? "Cookware rack" : "Pantry shelf"}
      >
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            className="provision-item"
            disabled={disabled}
            data-provision={c.label}
            data-action-key={c.key}
            data-action-kind={c.kind}
            aria-pressed={selected?.key === c.key}
            aria-label={c.label}
            onPointerDown={start}
            onPointerMove={(e) => move(e, c)}
            onPointerCancel={release}
            onLostPointerCapture={release}
            onPointerUp={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              const drop = d.moved && isOver(e.clientX, e.clientY);
              blockClick.current = d.moved;
              release();
              if (drop) place(c);
            }}
            onClick={(e) => {
              if (e.detail && blockClick.current) {
                blockClick.current = false;
                return;
              }
              setPicked(c.label);
            }}
          >
            <span
              className="provision-prop"
              style={sprite(c.label)}
              aria-hidden="true"
            />
            <span className="provision-label">{c.label}</span>
          </button>
        ))}
      </div>
      <p className="provision-note" aria-live="polite">
        {selected
          ? descriptions[objects.indexOf(selected.label)]
          : "Pick an item to inspect it, or drag it straight to your station."}
      </p>
      <button
        ref={landing}
        type="button"
        data-provision-place=""
        className={"provision-landing" + (above ? " is-over" : "")}
        disabled={disabled || !selected}
        onClick={() => selected && place(selected)}
      >
        <Destination size={23} strokeWidth={1.5} />
        <span>
          {selected
            ? kettle
              ? "Set on the hob"
              : "Set on the board"
            : kettle
              ? "Stove hob"
              : "Cutting board"}
        </span>
        {selected && <CornerDownLeft size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}
