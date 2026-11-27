import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  BookOpen,
  Check,
  ChevronDown,
  Circle,
  GlassWater,
  Hand,
  MessageCircleMore,
  NotebookPen,
  ReceiptText,
  Send,
  Sparkles,
  Star,
  Ticket,
  TrainFront,
  UtensilsCrossed,
} from "lucide-react";
import type {
  SupperAction,
  SupperControl,
  SupperState,
  SupperView,
} from "../../server/supper/rules";
import {
  activePlating,
  hatchBellCode,
  cleanToast,
  toastLimit,
  view,
} from "../../server/supper/rules";
import { stops } from "../../server/supper/menu";
import GalleyTool, { GameCue, isGalleyTool } from "./GalleyTool";
import Trolley from "./Trolley";
import Plating, { PlateArrangement } from "./Plating";
import ProvisionRack, { isProvision } from "./ProvisionRack";
import { workDraftKey } from "./useWorkDraft";
import MenuKeepsake from "./MenuKeepsake";
import "./play.css";

export type SupperCommand = Omit<SupperAction, "id">;
export type PlayProps = {
  room: string;
  state: SupperState;
  role: 0 | 1;
  onAction: (action: SupperCommand) => void;
  pending: boolean;
  connected: boolean;
  peer: boolean;
};
type KitchenArt = "board" | "bowl" | "pan" | "oven" | "plate";
const guestFoods = new Map(
  stops.flatMap((stop) =>
    stop.tickets.map((ticket) => [ticket.guest, ticket.food] as const),
  ),
);
function kitchenArt(v: SupperView, plated: boolean): KitchenArt {
  const technique = v.controls.find((c) => isGalleyTool(c))?.kind;
  if (plated) return "plate";
  if (technique === "knead") return "bowl";
  if (technique === "chop") return "board";
  if (technique === "stir" || technique === "pour") return "pan";
  if (technique === "flip") return "oven";
  if (technique === "pass") return "board";
  const prep = v.roleName === "Pantry cook";
  if (!prep) return v.food === "pie" || v.food === "roast" ? "oven" : "pan";
  return v.food === "pie" || v.food === "roll" || v.food === "tart"
    ? "bowl"
    : "board";
}
const pad = (n: number) => String(n).padStart(2, "0");
function Stars({ count }: { count: number }) {
  return (
    <span className="gt-stars" role="img" aria-label={count + " of 3 stars"}>
      {[1, 2, 3].map((star) => (
        <Star
          key={star}
          size={13}
          aria-hidden="true"
          strokeWidth={1.5}
          fill={star <= count ? "currentColor" : "none"}
        />
      ))}
    </span>
  );
}
function Ledger({ v, open = false }: { v: SupperView; open?: boolean }) {
  if (!v.ledger.length) return null;
  const rows = (
    <ol className="gt-ledger-list">
      {v.ledger.map((entry, i) => (
        <li key={entry.guest}>
          <span className="gt-ledger-no">{pad(i + 1)}</span>
          {open &&
            (entry.arrangement ? (
              <div className="gt-ledger-arrangement">
                <PlateArrangement plating={entry.arrangement} />
              </div>
            ) : (
              <img
                className="gt-ledger-dish"
                src={"/supper/dish-" + guestFoods.get(entry.guest) + ".webp"}
                alt=""
                loading="lazy"
              />
            ))}
          <div>
            <strong>{entry.dish}</strong>
            <small>{entry.guest}</small>
          </div>
          <Stars count={entry.stars} />
        </li>
      ))}
    </ol>
  );
  return open ? (
    <section className="gt-ledger-full">
      <h3>
        <ReceiptText size={19} /> Tonight’s menu
      </h3>
      {rows}
      <p className="gt-total">
        <span>Service stars</span>
        <b>
          {v.score} / {v.best}
        </b>
      </p>
    </section>
  ) : (
    <details className="gt-ledger">
      <summary>
        <BookOpen size={16} />
        <span>Service book</span>
        <small>
          {v.served} of {v.courses} served
        </small>
        <ChevronDown size={15} />
      </summary>
      {rows}
    </details>
  );
}
function Partner({
  v,
  role,
  peer,
}: {
  v: SupperView;
  role: 0 | 1;
  peer: boolean;
}) {
  const other = role === 0 ? 1 : 0;
  return (
    <div className="gt-partner">
      <div className="gt-partner-line">
        <span className={"gt-status-lamp" + (peer ? " online" : "")} />
        <b>{other === 0 ? "Harsha" : "Mingy"}</b>
        <span>·</span>
        <span>{v.partnerRole}</span>
      </div>
      <p>{peer ? v.partnerTask : "Waiting for your partner to board."}</p>
    </div>
  );
}
function SimpleButton({
  c,
  disabled,
  onChoose,
  guest,
}: {
  c: SupperControl;
  disabled: boolean;
  onChoose: (c: SupperControl) => void;
  guest?: { kind: string; guest: string; dish: string };
}) {
  const Icon =
    c.kind === "ring"
      ? BellRing
      : c.kind === "toast"
        ? GlassWater
        : c.kind === "choice"
          ? Circle
          : ArrowRight;
  return (
    <button
      type="button"
      className={
        "gt-action gt-action-" + c.kind + (guest ? " gt-guest-choice" : "")
      }
      disabled={disabled}
      data-action-key={c.key}
      data-action-kind={c.kind}
      aria-label={c.label}
      onClick={() => onChoose(c)}
    >
      {guest ? (
        <img
          src={"/supper/guest-" + guest.kind + ".webp"}
          alt=""
          width="44"
          height="52"
        />
      ) : (
        <Icon
          aria-hidden="true"
          size={c.kind === "choice" ? 10 : 16}
          strokeWidth={1.6}
        />
      )}
      {guest ? (
        <span>
          <b>{guest.guest}</b>
          <small>{guest.dish}</small>
        </span>
      ) : (
        <span>{c.label}</span>
      )}
      {c.kind === "choice" && (
        <ArrowRight className="gt-action-arrow" size={15} aria-hidden="true" />
      )}
    </button>
  );
}
function Route({ v }: { v: SupperView }) {
  return (
    <div
      className="gt-route"
      aria-label={"Stop " + (v.stop + 1) + " of " + v.stops}
    >
      <TrainFront size={15} strokeWidth={1.5} />
      <div className="gt-route-track">
        {Array.from({ length: v.stops }, (_, i) => (
          <i
            key={i}
            className={i === v.stop ? "current" : i < v.stop ? "done" : ""}
          />
        ))}
      </div>
      <span>
        {pad(v.stop + 1)} / {pad(v.stops)}
      </span>
    </div>
  );
}
function ServiceWindow({ v }: { v: SupperView }) {
  return (
    <header className="gt-station" key={v.scenery}>
      <img
        src={"/supper/stop-" + v.scenery + ".webp"}
        alt=""
        fetchPriority="high"
      />
      <div className="gt-station-ink">
        <span className="gt-label">
          <TrainFront size={15} /> Now at the platform
        </span>
        <h1>{v.station}</h1>
      </div>
      <Route v={v} />
    </header>
  );
}
function Dedication({
  c,
  disabled,
  submit,
}: {
  c: SupperControl;
  disabled: boolean;
  submit: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const clean = cleanToast(text);
  return (
    <form
      className="gt-dedication"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && clean) submit(clean);
      }}
    >
      <label htmlFor="gt-toast">Write your own toast</label>
      <textarea
        id="gt-toast"
        value={text}
        rows={2}
        onChange={(e) =>
          setText([...e.target.value].slice(0, toastLimit).join(""))
        }
      />
      <button
        className="gt-action gt-action-toast"
        type="submit"
        data-action-key={c.key}
        data-action-kind={c.kind}
        disabled={disabled || !clean}
      >
        <GlassWater size={16} />
        {c.label}
      </button>
    </form>
  );
}
function Actions({
  v,
  disabled,
  simple,
  onChoose,
  room,
  role,
}: {
  v: SupperView;
  disabled: boolean;
  simple: boolean;
  room: string;
  role: 0 | 1;
  onChoose: (c: SupperControl, value?: number, text?: string) => void;
}) {
  const choices = v.controls.filter((c) => c.kind !== "press");
  if (choices.length === 2 && choices.every((c) => c.kind === "ring")) {
    return (
      <div className="hatch-bells">
        {choices.map((c, i) => (
          <button
            key={c.key}
            type="button"
            aria-label={c.label}
            data-action-key={c.key}
            data-action-kind={c.kind}
            disabled={disabled}
            onClick={() => onChoose(c)}
          >
            <span
              className={"bell-figure bell-" + (i ? "high" : "low")}
              aria-hidden="true"
            >
              <i />
              <b />
              <em />
            </span>
            <span>{c.label}</span>
          </button>
        ))}
      </div>
    );
  }
  if (choices.length && choices.every(isProvision)) {
    const rackKey = workDraftKey(room, role, choices[0].key + "/rack");
    return (
      <div className="gt-actions">
        <ProvisionRack
          key={rackKey}
          draftKey={rackKey}
          choices={choices}
          disabled={disabled}
          onChoose={onChoose}
        />
      </div>
    );
  }
  return (
    <div className="gt-actions" key={v.stepKey}>
      {choices.map((c) =>
        c.kind === "dedicate" ? (
          <Dedication
            key={c.key}
            c={c}
            disabled={disabled}
            submit={(text) => onChoose(c, undefined, text)}
          />
        ) : isGalleyTool(c) ? (
          <GalleyTool
            key={c.key}
            control={c}
            disabled={disabled}
            simple={simple}
            food={v.food}
            draftKey={workDraftKey(room, role, c.key)}
            onComplete={(n) => onChoose(c, n)}
          />
        ) : (
          <SimpleButton
            key={c.key}
            c={c}
            disabled={disabled}
            onChoose={onChoose}
            guest={
              v.phase === "platform" && c.kind === "choice"
                ? stops[v.stop].tickets.find((t) =>
                    c.label.startsWith(t.guest + " ·"),
                  )
                : undefined
            }
          />
        ),
      )}
    </div>
  );
}
function GalleyGame({
  room,
  state,
  role,
  onAction,
  pending,
  connected,
  peer,
}: PlayProps) {
  const v = view(state, role);
  const disabled = !connected || pending;
  const [simple, setSimple] = useState(() => {
    try {
      const saved = localStorage.getItem("supper-steady-hands");
      return saved === "on";
    } catch {
      return false;
    }
  });
  const prev = useRef({ phase: v.phase, stop: v.stop, served: v.served });
  const lastSend = useRef("");
  const heard = useRef({ course: v.course, bells: state.work.bells });
  useEffect(() => {
    const now = state.work.bells;
    if (
      connected &&
      role === 0 &&
      state.phase === "service" &&
      state.stop === 2 &&
      heard.current.course === v.course &&
      now === heard.current.bells + 1
    ) {
      GameCue(
        hatchBellCode(state)[now - 1] === "Low" ? "bell-low" : "bell-high",
      );
    }
    heard.current = { course: v.course, bells: now };
  }, [state, role, connected, v.course]);
  useEffect(() => {
    const prior = prev.current;
    if (v.served > prior.served) GameCue("serve");
    else if (
      (v.phase === "platform" && prior.phase !== "platform") ||
      (v.phase === "ending" && prior.phase !== "ending")
    )
      GameCue("arrive");
    prev.current = { phase: v.phase, stop: v.stop, served: v.served };
  }, [v.phase, v.stop, v.served]);
  useEffect(() => {
    if (!pending) lastSend.current = "";
  }, [pending, state.version]);
  function choose(c: SupperControl, value?: number, text?: string) {
    if (disabled || lastSend.current) return;
    const stamp = c.key + "@" + v.revision;
    lastSend.current = stamp;
    GameCue(
      c.kind === "ring"
        ? c.label === "Low bell"
          ? "bell-low"
          : c.label === "High bell"
            ? "bell-high"
            : "bell"
        : c.kind === "chop" || c.kind === "stamp"
          ? "chop"
          : c.kind === "stir"
            ? "stir"
            : c.kind === "pass"
              ? "pass"
              : c.kind === "pour"
                ? "pour"
                : "click",
    );
    onAction({
      key: c.key,
      revision: v.revision,
      ...(value === undefined ? {} : { value }),
      ...(text === undefined ? {} : { text }),
    });
  }
  function toggleSimple() {
    setSimple(!simple);
    try {
      localStorage.setItem("supper-steady-hands", simple ? "off" : "on");
    } catch {
      /* private storage */
    }
  }
  const service = v.phase === "service";
  const ending = v.phase === "ending";
  const arrival = v.phase === "platform";
  const ticketCall = v.controls.find((c) => c.kind === "press");
  const plated = state.receipt || state.work.handoff >= 2;
  const art = kitchenArt(v, plated);
  const arranging = activePlating(state);
  const servedArrangement = state.work.plating?.complete
    ? state.work.plating
    : null;
  const hasTechnique = v.controls.some(isGalleyTool);
  const handsOn = hasTechnique || v.controls.some(isProvision);
  const showNotice = v.feedback && v.feedback !== v.instruction;
  const workActions = (
    <Actions
      v={v}
      disabled={disabled}
      simple={simple}
      onChoose={choose}
      room={room}
      role={role}
    />
  );
  const assist = hasTechnique ? (
    <button
      type="button"
      className="gt-assist"
      aria-pressed={simple}
      aria-label="Steady hands"
      title="Use one press for cooking gestures"
      onClick={toggleSimple}
    >
      <Hand size={13} aria-hidden="true" /> Steady hands{" "}
      <i>{simple ? "On" : "Off"}</i>
    </button>
  ) : null;
  return (
    <section
      className={"gt-play gt-phase-" + v.phase}
      data-phase={v.phase}
      data-stop={v.stop}
      data-course={v.course}
      data-role={role}
      aria-label="Dining car"
    >
      {service ? (
        <>
          <ServiceWindow v={v} />
          <div className="gt-dining-spread">
            <aside
              className={"gt-ticket" + (state.receipt ? " gt-receipted" : "")}
              key={v.guest}
            >
              <div className="gt-ticket-code">
                <span>
                  <Ticket size={14} /> Dining slip
                </span>
                <b>№ {pad(v.course)}</b>
              </div>
              <div className="gt-passenger">
                <img
                  src={"/supper/guest-" + v.guestKind + ".webp"}
                  alt={v.guest + ", the " + v.guestKind}
                />
                <div>
                  <span className="gt-label">
                    {state.receipt ? "Served to" : "Passenger"}
                  </span>
                  <h2>{v.guest}</h2>
                </div>
              </div>
              <div className="gt-order-name">
                <h3>{v.dish}</h3>
                {state.receipt && v.ledger.length > 0 && (
                  <Stars count={v.ledger[v.ledger.length - 1].stars} />
                )}
              </div>
              <p className="gt-guest-story">{v.story}</p>
              {handsOn && servedArrangement && (
                <div className="gt-ticket-arrangement">
                  <PlateArrangement plating={servedArrangement} />
                </div>
              )}
            </aside>
            <div className="gt-work-area">
              <section className="gt-counter" aria-label="Your station">
                <div className="gt-counter-head">
                  <span>
                    <UtensilsCrossed size={16} /> {v.roleName}
                  </span>
                  <small>{role === 0 ? "Harsha" : "Mingy"}</small>
                </div>
                {arranging ? (
                  <Plating
                    room={room}
                    state={state}
                    role={role}
                    onAction={onAction}
                    pending={pending}
                    connected={connected}
                    peer={peer}
                  />
                ) : (
                  <div
                    className={handsOn ? "gt-work gt-work-table" : "gt-work"}
                  >
                    {!handsOn && (
                      <div className={"gt-art gt-art-" + art} key={art}>
                        {servedArrangement ? (
                          <div className="gt-dish-arrangement">
                            <PlateArrangement plating={servedArrangement} />
                          </div>
                        ) : (
                          <img
                            src={
                              plated
                                ? "/supper/dish-" + v.food + ".webp"
                                : "/supper/galley-" + art + ".webp"
                            }
                            alt={plated ? v.dish : ""}
                          />
                        )}
                        {(art === "pan" ||
                          art === "oven" ||
                          art === "plate") && (
                          <div className="gt-steam" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </div>
                        )}
                      </div>
                    )}
                    <div className="gt-command">
                      <div className="gt-command-title">
                        {state.receipt && (
                          <span className="gt-served-stamp">
                            <Check size={13} />
                            Served
                          </span>
                        )}
                        <h2>
                          {hasTechnique && !state.receipt
                            ? v.controls.find(isGalleyTool)?.label
                            : v.heading}
                        </h2>
                      </div>
                      {v.instruction !== v.controls[0]?.label + "." && (
                        <p className="gt-instruction">{v.instruction}</p>
                      )}
                      {workActions}
                      {showNotice && (
                        <p className="gt-feedback" role="status">
                          {v.feedback}
                        </p>
                      )}
                      {assist}
                    </div>
                  </div>
                )}
                {(v.note || ticketCall) && (
                  <div className="gt-dispatch-note">
                    {v.note && (
                      <div className="gt-handwritten">
                        <NotebookPen size={15} />
                        <p>{v.note}</p>
                      </div>
                    )}
                    {ticketCall && (
                      <button
                        type="button"
                        className="gt-call"
                        title={ticketCall.detail}
                        data-action-key={ticketCall.key}
                        data-action-kind={ticketCall.kind}
                        disabled={disabled}
                        onClick={() => choose(ticketCall)}
                      >
                        <MessageCircleMore size={15} /> {ticketCall.label}{" "}
                        <Send size={12} />
                      </button>
                    )}
                  </div>
                )}
                <Partner v={v} role={role} peer={peer} />
              </section>
              <Ledger v={v} />
            </div>
          </div>
        </>
      ) : (
        <section
          className={"gt-postcard" + (ending ? " gt-postcard-ending" : "")}
        >
          <div className="gt-postcard-art" key={arrival ? v.scenery : v.phase}>
            <img
              src={
                arrival || ending || v.phase === "toast"
                  ? "/supper/stop-" + v.scenery + ".webp"
                  : "/supper/dining-car.webp"
              }
              alt=""
            />
            <div className="gt-postcard-caption">
              <span className="gt-label">
                {arrival ? (
                  <>
                    <TrainFront size={15} /> Stop {pad(v.stop + 1)}
                  </>
                ) : (
                  <>
                    {ending || v.phase === "toast" ? (
                      <GlassWater size={15} />
                    ) : (
                      <Ticket size={15} />
                    )}{" "}
                    {ending || v.phase === "toast"
                      ? "Thanksgiving night"
                      : "Thanksgiving service"}
                  </>
                )}
              </span>
              <h1>
                {arrival
                  ? v.station
                  : ending || v.phase === "toast"
                    ? "The home table"
                    : "The dining car"}
              </h1>
            </div>
          </div>
          <div className="gt-postcard-body">
            {arrival ? (
              <Route v={v} />
            ) : (
              <span className="gt-label gt-pass-no">
                {ending ? <Sparkles size={15} /> : <Ticket size={15} />}
                {ending
                  ? "The dining-car ledger"
                  : v.phase === "toast"
                    ? "The cooks’ table"
                    : "Crew ticket"}
              </span>
            )}
            <p className="gt-travel-story">{v.story}</p>
            <div className="gt-perforation" />
            <div className="gt-postcard-work">
              <h2>{v.heading}</h2>
              <p className="gt-instruction">{v.instruction}</p>
              {workActions}
              {assist}
              {showNotice && (
                <p className="gt-feedback" role="status">
                  {v.feedback}
                </p>
              )}
            </div>
            {ending ? (
              <div className="gt-wishes">
                {v.toast.map((wish, i) => (
                  <p key={i}>
                    <GlassWater size={16} />
                    <span>
                      <small>{i === 0 ? "Harsha" : "Mingy"}</small>“{wish}”
                    </span>
                  </p>
                ))}
              </div>
            ) : (
              <Partner v={v} role={role} peer={peer} />
            )}
          </div>
        </section>
      )}
      {ending && (
        <>
          <Ledger v={v} open />
          <div className="gt-keepsake">
            <MenuKeepsake state={state} />
          </div>
        </>
      )}
    </section>
  );
}
export default function Play(props: PlayProps) {
  if (props.state.phase === "crossing") return <Trolley {...props} />;
  return <GalleyGame {...props} />;
}
