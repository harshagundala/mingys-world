import { useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import {
  ArrowDownToLine,
  BellRing,
  Check,
  CircleDot,
  Feather,
  Mail,
  Radio,
  Send,
  Stamp,
  Ticket,
  TrainFront,
  Umbrella,
} from "lucide-react";
import { view } from "../../server/supper/rules";
import {
  trolleyBrief,
  trolleyGear,
  trolleyLanes,
  trolleyRounds,
} from "../../server/supper/trolley";
import type { SupperControl } from "../../server/supper/rules";
import type { PlayProps } from "./Play";
import "./trolley.css";

const coaches = ["linen", "mail", "sleeping"];
const crew = ["Harsha", "Mingy"];
const gearIcons = [ArrowDownToLine, Umbrella, BellRing];
const tipFor = (id: string | null) =>
  id === "left" ? -1 : id === "right" ? 1 : 0;

function CrossingView({
  beat,
  lane,
  gear,
  travel,
}: {
  beat: number;
  lane: number;
  gear: string | null;
  travel: boolean;
}) {
  const car = coaches[Math.min(beat, coaches.length - 1)];
  return (
    <div
      className={"trol-view" + (travel ? " trol-in-motion" : "")}
      style={{ "--trol-lane": lane } as CSSProperties}
    >
      <div className="trol-car-scene" key={car}>
        <img
          className="trol-photo"
          src={"/supper/coach-" + car + ".webp"}
          alt=""
        />
      </div>
      <div className="trol-vignette" />
      <div className="trol-view-count">
        <TrainFront size={17} />
        <span>
          {beat === coaches.length
            ? "Delivery made"
            : "Coach " + (beat + 1) + " / " + coaches.length}
        </span>
      </div>
      <div className="trol-window-title">
        <span className="trol-kicker">Between stations</span>
        <h1>{trolleyRounds[beat]?.name ?? "First-class post"}</h1>
      </div>
      <div
        className={"trol-cart" + (gear ? " gear-" + gear : "")}
        aria-hidden="true"
      >
        <div className="trol-tin first">
          <i />
        </div>
        <div className="trol-tin second">
          <i />
        </div>
        <div className="trol-parcel">
          <i />
        </div>
        <div className="trol-brass-brake" />
        <div className="trol-catcher" />
        <div className="trol-cartbell" />
        <div className="trol-handrail" />
        <div className="trol-cartwood" />
      </div>
      {beat === coaches.length && (
        <div className="trol-invite">
          <span>The Thanksgiving Special</span>
          <b>
            For the two
            <br />
            on kitchen duty
          </b>
          <Feather size={18} />
        </div>
      )}
    </div>
  );
}

function Runner({
  disabled,
  selected,
  onPreview,
  onPick,
  controls,
}: {
  disabled: boolean;
  selected: string | null;
  onPreview: (id: string | null) => void;
  onPick: (id: string) => void;
  controls: SupperControl[];
}) {
  const map = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const paths = [
    "M150 116 C150 83 142 77 113 65 S50 42 50 26",
    "M150 116 V26",
    "M150 116 C150 83 158 77 187 65 S250 42 250 26",
  ];
  function locate(e: PointerEvent<HTMLButtonElement>) {
    const r = map.current!.getBoundingClientRect();
    const x = Math.min(
      100,
      Math.max(0, ((e.clientX - r.left) / r.width) * 100),
    );
    const y = Math.min(
      100,
      Math.max(0, ((e.clientY - r.top) / r.height) * 100),
    );
    const target =
      y < 43 ? trolleyLanes[Math.min(2, Math.floor((x * 3) / 100))].id : null;
    return { x, y, target };
  }
  function cancel() {
    drag.current = null;
    setPoint(null);
    onPreview(null);
  }
  return (
    <div className="trol-dispatch" ref={map}>
      <svg viewBox="0 0 300 129" preserveAspectRatio="none" aria-hidden="true">
        {paths.map((d, i) => (
          <g
            key={d}
            className={
              selected === trolleyLanes[i].id ? "trol-selected-track" : ""
            }
          >
            <path d={d} strokeWidth="8" strokeDasharray="2 5" />
            <path d={d} strokeWidth="3" />
            <path className="trol-track-gap" d={d} strokeWidth="1" />
          </g>
        ))}
      </svg>
      <div className="trol-points">
        {trolleyLanes.map((lane) => {
          const c = controls.find((c) => c.key.endsWith(":" + lane.id));
          return (
            <button
              key={lane.id}
              type="button"
              className={selected === lane.id ? "set" : ""}
              data-action-key={c?.key}
              data-action-kind={c?.kind}
              disabled={disabled || !c}
              onPointerEnter={() => !disabled && onPreview(lane.id)}
              onPointerLeave={() => onPreview(null)}
              onFocus={() => !disabled && onPreview(lane.id)}
              onBlur={() => onPreview(null)}
              onClick={() => {
                cancel();
                onPick(lane.id);
              }}
            >
              {lane.label}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="trol-route-token"
        tabIndex={-1}
        disabled={disabled}
        aria-label="Drag the trolley to a runner"
        title="Drag the trolley, or choose a runner"
        style={point ? { left: point.x + "%", top: point.y + "%" } : undefined}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || disabled) return;
          drag.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== drag.current) return;
          const p = locate(e);
          setPoint(p);
          onPreview(p.target);
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== drag.current) return;
          const p = locate(e);
          cancel();
          if (p.target) onPick(p.target);
        }}
        onPointerCancel={cancel}
        onLostPointerCapture={() => {
          if (drag.current !== null) cancel();
        }}
      >
        <TrainFront size={17} />
      </button>
    </div>
  );
}

export default function Trolley({
  state,
  role,
  onAction,
  pending,
  connected,
  peer,
}: PlayProps) {
  const t = state.trolley,
    v = view(state, role),
    brief = trolleyBrief(t, role);
  const previous = useRef(t.beat);
  const [moving, setMoving] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const round = trolleyRounds[t.beat],
    mine = t.locked[role],
    partner = t.locked[role === 0 ? 1 : 0];
  const disabled = !connected || pending;
  const cue = (name: string) =>
    window.dispatchEvent(new CustomEvent("supper:cue", { detail: name }));
  useEffect(() => {
    if (previous.current === t.beat) return;
    previous.current = t.beat;
    setMoving(true);
    setPreview(null);
    cue("arrive");
    const timer = window.setTimeout(() => setMoving(false), 950);
    return () => window.clearTimeout(timer);
  }, [t.beat]);
  useEffect(() => {
    const upcoming = coaches[t.beat + 1];
    if (upcoming) {
      const img = new Image();
      img.src = "/supper/coach-" + upcoming + ".webp";
    }
  }, [t.beat]);
  const controlFor = (id: string) =>
    v.controls.find((c) => c.key.endsWith(":" + id));
  const pick = (id: string) => {
    const control = controlFor(id);
    if (!control || disabled) return;
    cue(
      id === "bell" || id === "call"
        ? "bell"
        : id === "stamp"
          ? "serve"
          : "pass",
    );
    onAction({ revision: v.revision, key: control.key });
  };
  const call = controlFor("call"),
    stamp = controlFor("stamp");
  const previousRound = t.beat > 0 ? trolleyRounds[t.beat - 1] : null;
  const partnerStatus = !peer
    ? "Waiting for " + crew[1 - role] + " to rejoin."
    : mine && round
      ? "Your position is held. " + crew[1 - role] + " can make the next move."
      : partner && round
        ? crew[1 - role] + " is in position."
        : "";
  return (
    <section className="trol" aria-label="Night mail trolley">
      <CrossingView
        beat={t.beat}
        lane={tipFor(preview || t.locked[0])}
        gear={t.locked[1]}
        travel={moving}
      />
      <div className="trol-desk">
        <div className="trol-instrument">
          <span className="trol-kicker">
            {round ? (
              role === 0 ? (
                <>
                  <CircleDot size={15} /> Trolley driver
                </>
              ) : (
                <>
                  <BellRing size={15} /> Trolley guard
                </>
              )
            ) : (
              <>
                <Ticket size={15} /> Special delivery
              </>
            )}
          </span>
          <h2>
            {round
              ? role === 0
                ? "Choose your runner"
                : "Work the trolley"
              : brief.heading}
          </h2>
          <p className="trol-story">{round?.story ?? brief.instruction}</p>
          {round ? (
            <>
              <p className="trol-instruction">{brief.instruction}</p>
              {role === 0 ? (
                <Runner
                  disabled={disabled || !!mine}
                  selected={mine}
                  onPreview={setPreview}
                  onPick={pick}
                  controls={v.controls}
                />
              ) : (
                <div className="trol-controls trol-gear">
                  {trolleyGear.map((g, i) => {
                    const Icon = gearIcons[i],
                      c = controlFor(g.id);
                    return (
                      <button
                        type="button"
                        className={mine === g.id ? "set" : ""}
                        key={g.id}
                        disabled={disabled || !c}
                        data-action-key={c?.key}
                        data-action-kind={c?.kind}
                        onClick={() => pick(g.id)}
                      >
                        <i>
                          <Icon size={23} />
                        </i>
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {t.needsHint[role] && (
                <p role="status" className="trol-brake-msg">
                  The safety stop caught the trolley. Check the signal and try
                  again.
                </p>
              )}
            </>
          ) : stamp ? (
            <button
              type="button"
              className="trol-primary"
              disabled={disabled}
              data-action-key={stamp.key}
              data-action-kind={stamp.kind}
              onClick={() => pick("stamp")}
            >
              <Stamp size={17} />
              {stamp.label}
            </button>
          ) : (
            <p role="status">
              <Check size={14} /> Your mark is on the place card.
            </p>
          )}
          {partnerStatus && (
            <p className="trol-status" role="status">
              <span />
              {partnerStatus}
            </p>
          )}
        </div>
        <aside className="trol-signal">
          {round ? (
            <>
              <span className="trol-kicker">
                <Radio size={15} /> Signal for {crew[1 - role]}
              </span>
              <p>{brief.clue}</p>
              {call ? (
                <button
                  type="button"
                  className="trol-send"
                  disabled={disabled}
                  data-action-key={call.key}
                  data-action-kind={call.kind}
                  onClick={() => pick("call")}
                >
                  <Send size={14} />
                  {call.label}
                </button>
              ) : (
                <span className="trol-sent">
                  <Check size={15} /> Signal sent
                </span>
              )}
              {brief.incoming && (
                <div className="trol-incoming" role="status">
                  <Mail size={15} />
                  <p>{brief.incoming}</p>
                </div>
              )}
            </>
          ) : (
            <>
              <span className="trol-kicker">
                <Mail size={15} /> Postmark
              </span>
              <p>
                Harsha &amp; Mingy
                <br />
                Thanksgiving night
              </p>
            </>
          )}
          {previousRound && (
            <p className="trol-landed">{previousRound.payoff}</p>
          )}
        </aside>
      </div>
    </section>
  );
}
