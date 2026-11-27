import { useId, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowUp,
  Check,
  Hand,
  Paperclip,
  Stamp,
  Ticket,
  TrainFront,
} from "lucide-react";
import type { SupperControl } from "../../server/supper/rules";
import type { Food } from "../../server/supper/menu";
import { useWorkDraft } from "./useWorkDraft";
import { chopIngredients } from "./kitchenWork";
import { freshServiceWork, serviceEquipment, serviceMove } from "./serviceWork";
import "./serviceTool.css";

type Props = {
  control: SupperControl;
  food: Food;
  draftKey: string;
  disabled: boolean;
  simple: boolean;
  onComplete: (quality: number) => void;
  artSurface?: HTMLElement | null;
};
type Drag = {
  id: number;
  part: string;
  x: number;
  y: number;
  moved: boolean;
  button: HTMLButtonElement;
  cord?: { path: SVGPathElement; original: string; bounds: DOMRect };
};
type PartOptions = {
  drag?: boolean;
  complete?: boolean;
};

export default function ServiceTool({
  control,
  food,
  draftKey,
  disabled,
  simple,
  onComplete,
}: Props) {
  const { job, role, nextTicket, destination } = serviceEquipment(control);
  const [work, save] = useWorkDraft(draftKey, freshServiceWork);
  const [feedback, setFeedback] = useState("");
  const [lastImpression, setLastImpression] = useState("");
  const root = useRef<HTMLDivElement>(null),
    drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const helps = useId();
  const seat = role ? "B" : "A";
  const handle = job === "lift-left" ? "left" : "right";
  const completedMark = disabled ? lastImpression : "";
  function apply(parts: string[]) {
    if (disabled || !parts.length) return;
    let next = work;
    for (const part of parts) {
      const step = serviceMove(job, role, next, part);
      if (step.done) {
        if (next !== work) save(next);
        setFeedback("");
        setLastImpression(part);
        onComplete(1);
        return;
      }
      next = step.work;
      setFeedback(step.hint);
    }
    if (next !== work) {
      save(next);
      window.dispatchEvent(
        new CustomEvent("supper:cue", {
          detail: job === "stamp" ? "chop" : "click",
        }),
      );
    }
  }
  function clearDrag() {
    const active = drag.current;
    if (!active) return;
    const { button, cord } = active;
    if (cord) cord.path.setAttribute("d", cord.original);
    button.classList.remove("svc-dragging");
    button.style.removeProperty("--svc-dx");
    button.style.removeProperty("--svc-dy");
    drag.current = null;
  }
  function pointerDown(e: PointerEvent<HTMLButtonElement>, part: string) {
    if (disabled || !e.isPrimary || e.button !== 0) return;
    suppressClick.current = false;
    drag.current = {
      id: e.pointerId,
      part,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      button: e.currentTarget,
    };
    if (job === "knot") {
      const cord = root.current?.querySelector<SVGPathElement>(
        part === "tail-left" ? ".svc-cord-teal" : ".svc-cord-red",
      );
      const bounds = cord?.ownerSVGElement?.getBoundingClientRect();
      if (cord && bounds && bounds.width && bounds.height)
        drag.current.cord = {
          path: cord,
          original: cord.getAttribute("d") ?? "",
          bounds,
        };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 6) return;
    g.moved = true;
    if (g.cord) {
      const { bounds, path } = g.cord;
      const x = ((e.clientX - bounds.left) * 360) / bounds.width,
        y = ((e.clientY - bounds.top) * 200) / bounds.height;
      const left = g.part === "tail-left",
        from = left ? 7 : 353,
        mid = (x + from) * 0.5;
      path.setAttribute(
        "d",
        "M" +
          from +
          " 85 C" +
          (left ? 35 : 325) +
          " 96 " +
          mid.toFixed(1) +
          " " +
          (y + 16).toFixed(1) +
          " " +
          x.toFixed(1) +
          " " +
          y.toFixed(1),
      );
    }
    g.button.classList.add("svc-dragging");
    g.button.style.setProperty("--svc-dx", dx + "px");
    g.button.style.setProperty("--svc-dy", dy + "px");
  }
  function pointerUp(e: PointerEvent<HTMLButtonElement>) {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.moved) {
      clearDrag();
      return;
    }
    const drop = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => el.closest<HTMLElement>("[data-service-part]"))
      .find((el) => el && el !== g.button && root.current?.contains(el));
    clearDrag();
    suppressClick.current = true;
    apply(drop ? [g.part, drop.dataset.servicePart!] : [g.part]);
  }
  function part(
    id: string,
    label: string,
    content: ReactNode,
    opts: PartOptions = {},
  ) {
    const movable = !!opts.drag;
    const selected = work.picked === id;
    return (
      <button
        type="button"
        className={
          "svc-part svc-" +
          id +
          (selected ? " svc-picked" : "") +
          (opts.complete ? " svc-complete" : "")
        }
        data-service-part={id}
        aria-label={label}
        title={label}
        disabled={disabled || opts.complete}
        aria-describedby={helps}
        onPointerDown={(e) => {
          // A source can disappear as soon as it is dropped (the folded cloth
          // moves onto its handle). In that case there may be no trailing click.
          // The next physical press always begins a new interaction.
          suppressClick.current = false;
          if (movable) pointerDown(e, id);
        }}
        onPointerMove={movable ? pointerMove : undefined}
        onPointerUp={movable ? pointerUp : undefined}
        onLostPointerCapture={movable ? clearDrag : undefined}
        onPointerCancel={movable ? clearDrag : undefined}
        onClick={(e) => {
          if (e.detail && suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          apply([id]);
        }}
      >
        {content}
      </button>
    );
  }
  const picked = work.picked,
    tied = work.tied;
  function guidance() {
    switch (job) {
      case "ticket":
        return "Punch your reserved seat on the ticket.";
      case "docket":
        return picked
          ? "Take the loose order slip."
          : "Lift the brass clip to release the next order.";
      case "board":
        return picked
          ? "Set it on the stove ledge."
          : "Move the prep board from the pantry to the stove.";
      case "plate":
        return picked
          ? "Set it on the receiving ledge."
          : "Move the plate to the serving window.";
      case "hatch":
        return picked
          ? "Use the pull to raise the sash."
          : "Turn the latch to release the sash.";
      case "stamp":
        return picked
          ? "Press the seal into the parcel tag."
          : "Dab the seal on the ink pad.";
      case "knot":
        if (picked) return "Thread this end through the opposite eyelet.";
        return tied
          ? "Take the remaining end of twine."
          : "Thread each loose end through the opposite eyelet.";
      case "lift-right":
      case "lift-left":
        if (picked === "wrapped")
          return "Lift the handle wrapped in your cloth.";
        return picked
          ? "Wrap the " + handle + " handle."
          : "Take the folded cloth for the " + handle + " handle.";
    }
  }
  let scene: ReactNode;
  if (job === "ticket") {
    scene = (
      <div className="svc-ticket-paper">
        <div className="svc-ticket-mast">
          <TrainFront aria-hidden="true" size={17} />
          <span>DINING CAR</span>
          <span>26 NOV</span>
        </div>
        <div className="svc-ticket-guest">
          <b>{role ? "Mingy" : "Harsha"}</b>
          <span>
            Reserved seat <strong>{seat}</strong>
          </span>
        </div>
        <div className="svc-seat-row">
          {(["a", "b"] as const).map((letter) => (
            <span key={letter}>
              {part(
                "seat-" + letter,
                "Punch seat " + letter.toUpperCase(),
                <>
                  {completedMark === "seat-" + letter ? (
                    <i />
                  ) : (
                    letter.toUpperCase()
                  )}
                </>,
              )}
            </span>
          ))}
        </div>
      </div>
    );
  } else if (job === "docket") {
    scene = (
      <>
        <div className="svc-docket-stack" />
        <div className="svc-docket-paper">
          <small>ORDER DUPLICATE</small>
          <strong>{nextTicket.guest}</strong>
          <span>{nextTicket.dish}</span>
          {part(
            "clip",
            "Lift the spring clip",
            <Paperclip aria-hidden size={28} />,
            { complete: picked === "clip" },
          )}
          {part(
            "next-slip",
            "Pull the next ticket",
            <>
              <Ticket size={15} /> Pull slip
            </>,
          )}
        </div>
      </>
    );
  } else if (job === "board" || job === "plate") {
    scene = (
      <>
        <div className="svc-window" aria-hidden="true" />
        {part(
          "landing",
          job === "board"
            ? "Set the board at the stove"
            : "Set the plate on the serving ledge",
          <span>
            {job === "board" ? "Stove ledge" : "Serving ledge"}
            <ArrowDownToLine size={16} />
          </span>,
        )}
        {part(
          "source",
          job === "board" ? "Pick up the prep board" : "Pick up the plate",
          <>
            <img
              draggable={false}
              src={
                job === "board"
                  ? "/supper/workbench/" +
                    (chopIngredients[food]?.[0] ?? "dough") +
                    ".webp"
                  : "/supper/dish-" + food + ".webp"
              }
              alt=""
            />
            <i>
              <Hand size={14} />
            </i>
          </>,
          { drag: true },
        )}
      </>
    );
  } else if (job === "hatch") {
    scene = (
      <>
        <div className="svc-hatch-view" />
        <div
          className={
            "svc-shutter" + (completedMark === "sash" ? " svc-shutter-up" : "")
          }
        >
          <div className="svc-shutter-slats" />
        </div>
        {part(
          "latch",
          picked ? "Latch released" : "Turn the brass latch",
          <i />,
          { complete: picked === "latch" },
        )}
        {part(
          "sash",
          "Raise the serving sash",
          <>
            <span />
            <ArrowUp size={14} />
          </>,
        )}
      </>
    );
  } else if (job === "knot") {
    const leftTied = !!(tied & 1) || !!completedMark,
      rightTied = !!(tied & 2) || !!completedMark;
    scene = (
      <>
        <div className="svc-parcel-paper">
          <i />
          <b />
        </div>
        <svg
          className="svc-cords"
          viewBox="0 0 360 200"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d={
              leftTied
                ? "M7 85 C58 63 156 130 244 74 Q272 62 246 93"
                : "M7 85 C35 94 111 111 76 156"
            }
            className="svc-cord-teal"
          />
          <path
            d={
              rightTied
                ? "M353 91 C295 66 224 123 119 73 Q95 62 113 92"
                : "M353 91 C321 91 247 111 284 156"
            }
            className="svc-cord-red"
          />
        </svg>
        {(["left", "right"] as const).map((side) => (
          <span key={side}>
            {part("eye-" + side, "Thread the " + side + " eyelet", <i />, {
              complete: side === "left" ? rightTied : leftTied,
            })}
            {part(
              "tail-" + side,
              "Pick up the " + side + " end of twine",
              <i />,
              { complete: side === "left" ? leftTied : rightTied, drag: true },
            )}
          </span>
        ))}
      </>
    );
  } else if (job === "stamp") {
    scene = (
      <>
        <div className="svc-ink-lid" aria-hidden="true" />
        {part(
          "ink-pad",
          "Dab seal on ink pad",
          <>
            <Stamp size={26} />
            <span>INK</span>
          </>,
          { drag: true },
        )}
        {part(
          "parcel-tag",
          "Press seal on parcel tag",
          <>
            <small>DELIVER TO</small>
            <b>{destination}</b>
            <i>{completedMark ? "DISPATCHED" : "Seal here"}</i>
          </>,
        )}
      </>
    );
  } else {
    scene = (
      <>
        <div className="svc-tray">
          <img alt="" src={"/supper/dish-" + food + ".webp"} />
        </div>
        {(["left", "right"] as const).map((side) => (
          <span key={side}>
            {part(
              "handle-" + side,
              picked === "wrapped" && side === handle
                ? "Lift the wrapped " + side + " handle"
                : "Take the " + side + " handle",
              <>
                <i />
                {side === handle && picked === "wrapped" && <b />}
              </>,
            )}
          </span>
        ))}
        {part("cloth", "Pick up the folded cloth", <span />, {
          complete: picked === "wrapped",
          drag: true,
        })}
      </>
    );
  }
  return (
    <div
      ref={root}
      data-service-kind={job}
      data-action-key={control.key}
      data-action-kind={control.kind}
      data-impression={completedMark || undefined}
      className={"svc-tool svc-job-" + job}
    >
      <div className="svc-stage" role="group" aria-label={control.label}>
        {scene}
      </div>
      <p id={helps} className="svc-help" role="status">
        {feedback || guidance()}
      </p>
      {simple && (
        <button
          type="button"
          className="svc-assist"
          data-service-part="assist"
          disabled={disabled}
          onClick={() => onComplete(0.85)}
        >
          <Check size={15} />
          {control.label}
        </button>
      )}
    </div>
  );
}
