import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ButtonHTMLAttributes, KeyboardEvent, PointerEvent } from "react";
import {
  ArrowRight,
  CircleGauge,
  Hand,
  MousePointer2,
  RotateCw,
} from "lucide-react";
import type { SupperControl } from "../../server/supper/rules";

type Mode = "beat" | "hold" | "turn" | "slide";
export function isGalleyTool(control: SupperControl) {
  return ["chop", "stir", "pour", "knead", "flip", "stamp", "pass"].includes(
    control.kind,
  );
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const gold = 0.71;
function modeFor(control: SupperControl): Mode {
  if (control.kind === "pour" || control.kind === "knead") return "hold";
  if (control.kind === "stir") return "turn";
  if (control.kind === "pass") return "slide";
  return "beat";
}
const guidance: Record<Mode, string> = {
  beat: "Tap when the needle crosses the brass band.",
  hold: "Hold to fill. Let go inside the brass band.",
  turn: "Draw one circle, or hold the button to turn. Release to finish.",
  slide: "Slide the tray to the far end, then release. A tap also sends it.",
};
type Grip = {
  id: number | string;
  at: number;
  startX: number;
  angle: number;
  arc: number;
  moved: boolean;
};
export function GameCue(detail: string) {
  window.dispatchEvent(new CustomEvent("supper:cue", { detail }));
}
export default function GalleyTool({
  control,
  disabled,
  simple,
  onComplete,
  artSurface,
}: {
  control: SupperControl;
  artSurface?: HTMLElement | null;
  disabled: boolean;
  simple: boolean;
  onComplete: (quality: number) => void;
}) {
  const mode = modeFor(control);
  const needle = useRef<HTMLSpanElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const grip = useRef<Grip | null>(null);
  const epoch = useRef(0);
  const slide = useRef(0);
  const [holding, setHolding] = useState(false);
  function fill(now: number) {
    const g = grip.current;
    if (mode === "beat") {
      // A pendulum sweeps the entire scale; no clock or precision game gates service.
      return (1 - Math.cos(Math.max(0, now - epoch.current) / 590)) * 0.5;
    }
    if (!g) return 0;
    if (mode === "slide")
      return g.moved ? slide.current : clamp((now - g.at) / 1000);
    if (mode === "turn" && g.moved) return clamp(g.arc / (Math.PI * 1.9));
    return clamp((now - g.at) / (mode === "hold" ? 1450 : 1100));
  }
  function reset() {
    grip.current = null;
    slide.current = 0;
    setHolding(false);
  }
  function paint(v: number) {
    if (needle.current) needle.current.style.left = (v * 100).toFixed(1) + "%";
    if (surface.current)
      surface.current.style.setProperty("--tool-fill", v.toFixed(3));
    artSurface?.style.setProperty("--tool-fill", v.toFixed(3));
  }
  useEffect(() => {
    epoch.current = performance.now();
    let frame = 0;
    let previous = -100;
    function draw(now: number) {
      if (now - previous >= 30) {
        paint(fill(now));
        previous = now;
      }
      frame = requestAnimationFrame(draw);
    }
    if (!disabled && !simple && (mode === "beat" || holding))
      frame = requestAnimationFrame(draw);
    else paint(simple ? (mode === "turn" || mode === "slide" ? 1 : gold) : 0);
    return () => cancelAnimationFrame(frame);
  }, [disabled, simple, mode, holding]);
  useEffect(() => {
    const cancelOnHidden = () => {
      if (document.hidden) reset();
    };
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", cancelOnHidden);
    return () => {
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", cancelOnHidden);
    };
  }, []);
  useEffect(() => {
    if (disabled || simple) reset();
  }, [disabled, simple]);
  function start(id: number | string, x: number, angle: number) {
    if (disabled || grip.current) return;
    grip.current = {
      id,
      at: performance.now(),
      startX: x,
      angle,
      arc: 0,
      moved: false,
    };
    slide.current = 0;
    setHolding(true);
  }
  function finish() {
    if (disabled) {
      reset();
      return;
    }
    const val = fill(performance.now());
    let precision =
      mode === "turn" || mode === "slide"
        ? val
        : clamp(1 - Math.abs(val - gold) * 2);
    if (simple) precision = 0.85;
    reset();
    onComplete(precision);
  }
  function angleOf(e: PointerEvent<HTMLButtonElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(
      e.clientY - r.top - r.height / 2,
      e.clientX - r.left - r.width / 2,
    );
  }
  function pointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || disabled || simple || mode === "beat")
      return;
    start(e.pointerId, e.clientX, angleOf(e));
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    if (mode === "turn") {
      const current = angleOf(e);
      const delta = Math.atan2(
        Math.sin(current - g.angle),
        Math.cos(current - g.angle),
      );
      g.arc += Math.abs(delta);
      g.angle = current;
      if (g.arc > 0.21) g.moved = true;
    }
    if (mode === "slide") {
      const travel = e.clientX - g.startX;
      if (Math.abs(travel) > 5) g.moved = true;
      slide.current = clamp(
        travel / Math.min(170, e.currentTarget.clientWidth * 0.58),
      );
    }
  }
  function keyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat || disabled || grip.current) return;
    if (simple || mode === "beat") {
      finish();
      return;
    }
    start(e.key, 0, 0);
  }
  function keyUp(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (grip.current?.id === e.key) finish();
  }
  const Icon =
    mode === "turn"
      ? RotateCw
      : mode === "slide"
        ? ArrowRight
        : mode === "hold"
          ? Hand
          : MousePointer2;
  const input: ButtonHTMLAttributes<HTMLButtonElement> = {
    type: "button",
    disabled,
    onPointerDown: pointerDown,
    onPointerMove: pointerMove,
    onPointerUp: (e) => {
      if (grip.current?.id === e.pointerId) finish();
    },
    onPointerCancel: reset,
    onLostPointerCapture: (e) => {
      if (grip.current?.id === e.pointerId) reset();
    },
    onKeyDown: keyDown,
    onKeyUp: keyUp,
    onBlur: reset,
    onClick: (e) => {
      // Screen readers can activate a button without a preceding down/up sequence.
      if (simple || mode === "beat" || (e.detail === 0 && !disabled)) finish();
    },
  };
  return (
    <div
      className={"gt-tool gt-tool-" + mode + (holding ? " is-held" : "")}
      ref={surface}
    >
      {!simple && (
        <div className="gt-instrument" aria-hidden="true">
          <div className="gt-instrument-bar">
            <i className="gt-band" />
            <span className="gt-needle" ref={needle} />
          </div>
          <CircleGauge size={15} strokeWidth={1.6} />
        </div>
      )}
      {artSurface &&
        createPortal(
          <button
            {...input}
            tabIndex={-1}
            aria-label="Work on the food"
            className={
              "gt-food-touch gt-food-" + mode + (holding ? " is-held" : "")
            }
          >
            <span>
              <Icon size={21} strokeWidth={1.5} aria-hidden="true" />
            </span>
          </button>,
          artSurface,
        )}
      <button
        {...input}
        className="gt-tool-grip gt-primary"
        data-action-key={control.key}
        data-action-kind={control.kind}
        aria-label={control.label}
      >
        <Icon size={18} strokeWidth={1.65} aria-hidden="true" />
        <span>{control.label}</span>
      </button>
      {!simple && <small className="gt-tool-hint">{guidance[mode]}</small>}
    </div>
  );
}
