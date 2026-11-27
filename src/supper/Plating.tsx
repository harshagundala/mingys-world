import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import {
  Check,
  ChefHat,
  KeyRound,
  Leaf,
  RotateCcw,
  ScanLine,
} from "lucide-react";
import { activePlating, view } from "../../server/supper/rules";
import {
  ownedPieces,
  platingChecks,
  platingDesigns,
  servingPlan,
} from "../../server/supper/plating";
import type { PlatingState } from "../../server/supper/plating";
import type { PlayProps } from "./Play";
import "./plating.css";

function Food({
  piece,
  recipe,
}: {
  piece: number;
  recipe: PlatingState["recipe"];
}) {
  return (
    <span
      className="plating-token"
      aria-hidden="true"
      style={{
        backgroundImage: "url(/supper/plating-" + recipe + ".webp)",
        backgroundPosition: (piece * 100) / 3 + "% 50%",
      }}
    />
  );
}
type PlaneProps = {
  plating: PlatingState;
  selected?: number;
  guide?: boolean;
  disabled?: boolean;
  owned?: number[];
  onCell?: (cell: number) => void;
  onDragStart?: (e: PointerEvent<HTMLButtonElement>, piece: number) => void;
};
function PlateSurface({
  plating,
  selected,
  guide,
  disabled,
  owned,
  onCell,
  onDragStart,
}: PlaneProps) {
  const d = platingDesigns[plating.recipe],
    plan = guide ? servingPlan(plating) : null;
  return (
    <div
      className={"plating-scene plating-" + plating.recipe}
      aria-label={d.name}
    >
      <div className="plating-napkin" aria-hidden="true" />
      <div className="plating-dish">
        <div className="plating-pattern" aria-hidden="true" />
        {plating.recipe === "pie" ? (
          <div className="plating-key" aria-hidden="true">
            <KeyRound size={32} strokeWidth={1.6} />
          </div>
        ) : (
          <div className="plating-seal" aria-hidden="true">
            {plating.recipe === "tart" ? "❧" : "✥"}
          </div>
        )}
        {d.positions.map((spot, cell) => {
          const piece = plating.cells.indexOf(cell),
            ghost = plan?.indexOf(cell) ?? -1;
          const own = owned?.includes(piece),
            isPicked = piece >= 0 && selected === piece;
          const style = {
            left: spot.x + "%",
            top: spot.y + "%",
          } as CSSProperties;
          const label =
            spot.name + (piece >= 0 ? " · " + d.pieces[piece] : " · empty");
          const content = (
            <>
              {piece >= 0 ? (
                <Food piece={piece} recipe={plating.recipe} />
              ) : ghost >= 0 ? (
                <span className="plating-ghost">
                  <Food piece={ghost} recipe={plating.recipe} />
                </span>
              ) : (
                <span className="plating-mark">
                  {plating.recipe === "pie"
                    ? ["•", "·", "•", "•", "·", "•"][cell]
                    : cell + 1}
                </span>
              )}
            </>
          );
          const props = {
            "data-plating-cell": cell,
            "data-occupant": piece >= 0 ? piece : "",
            className:
              "plating-cell" +
              (piece >= 0 ? " occupied" : " empty") +
              (own ? " own" : "") +
              (isPicked ? " picked" : ""),
            style,
            title: label,
          };
          if (!onCell)
            return (
              <div {...props} key={cell} role="img" aria-label={label}>
                {content}
              </div>
            );
          return (
            <button
              {...props}
              key={cell}
              type="button"
              aria-label={label}
              disabled={disabled || (piece >= 0 && !own)}
              onPointerDown={(e) => {
                if (own) onDragStart?.(e, piece);
              }}
              onClick={() => onCell(cell)}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function PlateArrangement({ plating }: { plating: PlatingState }) {
  return platingDesigns[plating.recipe] ? (
    <div className="plating-kept">
      <PlateSurface plating={plating} />
    </div>
  ) : null;
}
type Drag = {
  piece: number;
  pointer: number;
  x: number;
  y: number;
  moved: boolean;
};
function PlatingTable({
  board,
  state,
  role,
  pending,
  connected,
  onAction,
}: PlayProps & { board: PlatingState }) {
  const design = platingDesigns[board.recipe],
    mine = ownedPieces(board, role);
  const [picked, setPicked] = useState<number | null>(null);
  const [guide, setGuide] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const pointer = useRef<Drag | null>(null);
  const ghost = useRef<HTMLSpanElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const swallowClick = useRef(false);
  const selected =
    picked !== null && mine.includes(picked)
      ? picked
      : (mine.find((i) => board.cells[i] === null) ?? mine[0]);
  const locked = pending || !connected;
  function place(piece: number, cell: number) {
    if (locked) return;
    const order = view(state, role).controls.find(
      (c) => c.kind === "place" && c.key.endsWith("/" + piece + ":" + cell),
    );
    if (!order) return;
    window.dispatchEvent(new CustomEvent("supper:cue", { detail: "pass" }));
    onAction({ key: order.key, revision: state.version });
    setPicked(cell < 0 ? piece : null);
  }
  function pickOrPlace(cell: number) {
    const occupied = board.cells.indexOf(cell);
    if (occupied >= 0) {
      if (mine.includes(occupied)) setPicked(occupied);
    } else place(selected, cell);
  }
  function begin(e: PointerEvent<HTMLButtonElement>, piece: number) {
    if (locked || !e.isPrimary || e.button !== 0) return;
    pointer.current = {
      piece,
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const drag = pointer.current;
    if (!drag || drag.pointer !== e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7)
      return;
    if (!drag.moved) {
      drag.moved = true;
      setDragging(drag.piece);
      setPicked(drag.piece);
    }
    if (ghost.current)
      ghost.current.style.transform =
        "translate(" +
        e.clientX +
        "px," +
        e.clientY +
        "px) translate(-50%,-50%)";
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    const drag = pointer.current;
    if (!drag || drag.pointer !== e.pointerId) return;
    if (drag.moved) {
      const hit = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("[data-plating-cell], [data-plating-lift]");
      if (hit && table.current?.contains(hit)) {
        const cell = hit.dataset.platingCell;
        place(drag.piece, cell === undefined ? -1 : Number(cell));
      }
      // Pointer capture directs the synthetic click back to the drag source.
      swallowClick.current = true;
    }
    cancel();
  }
  function cancel() {
    pointer.current = null;
    setDragging(null);
  }
  const checks = platingChecks(board);
  return (
    <div
      className="plating-board"
      ref={table}
      data-plating-recipe={board.recipe}
      onPointerDownCapture={() => {
        swallowClick.current = false;
      }}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClickCapture={(e) => {
        if (swallowClick.current && e.detail > 0) {
          swallowClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <div className="plating-heading">
        <h2>{design.name}</h2>
        <button
          className="plating-tracing"
          type="button"
          aria-label="Show serving stencil"
          aria-pressed={guide}
          onClick={() => setGuide(!guide)}
        >
          <ScanLine size={15} /> Stencil
        </button>
      </div>
      <p className="plating-request">{design.request}</p>
      <PlateSurface
        plating={board}
        selected={selected}
        guide={guide}
        disabled={locked}
        owned={mine}
        onCell={pickOrPlace}
        onDragStart={begin}
      />
      <div className="plating-bottom">
        <div className="plating-bin" data-plating-lift="">
          <div className="plating-bin-label">
            {role === board.pantry ? <Leaf size={14} /> : <ChefHat size={15} />}{" "}
            Your {role === board.pantry ? "garnishes" : "portions"}
          </div>
          <div className="plating-foods">
            {mine.map((i) => (
              <button
                type="button"
                key={i}
                data-plating-piece={i}
                onPointerDown={(e) => begin(e, i)}
                onClick={() => setPicked(i)}
                aria-pressed={i === selected}
                disabled={locked}
              >
                <Food piece={i} recipe={board.recipe} />
                <span>{design.pieces[i]}</span>
              </button>
            ))}
          </div>
          {board.cells[selected] !== null && (
            <button
              className="plating-lift"
              type="button"
              disabled={locked}
              onClick={() => place(selected, -1)}
              data-plating-remove={selected}
            >
              <RotateCcw size={13} /> Lift{" "}
              {design.pieces[selected].toLowerCase()}
            </button>
          )}
        </div>
        <div className="plating-marks" aria-live="polite">
          <p>Pick up a piece, then choose its spot. You can move it again.</p>
          {design.rules.map((text, i) => (
            <div key={text} className={checks[i] ? "satisfied" : ""}>
              <span>{checks[i] && <Check size={11} />}</span>
              {text}
            </div>
          ))}
        </div>
      </div>
      <span
        className="plating-drag"
        ref={ghost}
        hidden={dragging === null}
        aria-hidden="true"
      >
        {dragging !== null && <Food piece={dragging} recipe={board.recipe} />}
      </span>
    </div>
  );
}
export default function Plating(props: PlayProps) {
  const board = activePlating(props.state);
  return board ? (
    <PlatingTable
      key={board.recipe + "-" + props.role}
      {...props}
      board={board}
    />
  ) : null;
}
