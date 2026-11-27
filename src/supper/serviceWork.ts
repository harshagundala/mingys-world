import { stops, terminals } from "../../server/supper/menu.ts";
import type { SupperControl } from "../../server/supper/rules.ts";

export type ServiceJob =
  | "ticket"
  | "docket"
  | "board"
  | "plate"
  | "hatch"
  | "knot"
  | "stamp"
  | "lift-left"
  | "lift-right";

export function serviceEquipment(control: SupperControl) {
  const [, stopValue, , guestValue, seatValue, command] =
    control.key.split("/");
  const stop = Number(stopValue);
  const guest = Number(guestValue) === 1 ? 1 : 0;
  const role = Number(seatValue) === 1 ? 1 : 0;
  const pantry = stop % 2 === role;
  let job: ServiceJob;
  if (command === "board") job = "ticket";
  else if (command === "next") job = "docket";
  else if (command === "deliver") job = "board";
  else if (stop === 1) job = pantry ? "knot" : "stamp";
  else if (stop === 3) job = pantry ? "lift-left" : "lift-right";
  else job = pantry ? "hatch" : "plate";
  return {
    job,
    role,
    nextTicket: stops[stop].tickets[1 - guest],
    destination: terminals[guest],
  };
}

// 'picked' is the object in hand. The bitmask records the cords already tied.
export type ServiceWork = { picked: string; tied: number };
export const freshServiceWork = (): ServiceWork => ({ picked: "", tied: 0 });
export type ServiceMove = { work: ServiceWork; done: boolean; hint: string };

export function serviceMove(
  job: ServiceJob,
  role: number,
  work: ServiceWork,
  part: string,
): ServiceMove {
  const base = { work, done: false, hint: "" };
  const pick = (picked: string): ServiceMove => ({
    ...base,
    work: { ...work, picked },
  });
  const hint = (message: string): ServiceMove => ({ ...base, hint: message });
  const done: ServiceMove = { ...base, done: true };
  switch (job) {
    case "ticket": {
      const seat = role === 0 ? "a" : "b";
      return part === "seat-" + seat
        ? done
        : hint("Your reservation is seat " + seat.toUpperCase() + ".");
    }
    case "docket":
      if (part === "clip") return pick("clip");
      if (part === "next-slip")
        return work.picked === "clip"
          ? done
          : hint("Lift the spring clip to free the ticket.");
      break;
    case "board":
    case "plate":
      if (part === "source") return pick("source");
      if (part === "landing")
        return work.picked === "source"
          ? done
          : hint(
              job === "board"
                ? "Pick up the prep board first."
                : "Pick up the plate first.",
            );
      break;
    case "hatch":
      if (part === "latch") return pick("latch");
      if (part === "sash")
        return work.picked === "latch"
          ? done
          : hint("Turn the brass latch before lifting the sash.");
      break;
    case "stamp":
      if (part === "ink-pad") return pick("ink-pad");
      if (part === "parcel-tag")
        return work.picked === "ink-pad"
          ? done
          : hint("Ink the rubber seal first.");
      break;
    case "knot": {
      const bit = part.endsWith("left") ? 1 : 2;
      if (part === "tail-left" || part === "tail-right")
        return work.tied & bit ? base : pick(part);
      if (part !== "eye-left" && part !== "eye-right") break;
      if (!work.picked) return hint("Pick up a loose end of twine.");
      const tail = work.picked === "tail-left" ? 1 : 2;
      if (tail === bit) return hint("Cross the paper to the opposite eyelet.");
      if (work.tied & tail) return base;
      const tied = work.tied | tail;
      return tied === 3 ? done : { ...base, work: { picked: "", tied } };
    }
    case "lift-left":
    case "lift-right": {
      const side = job === "lift-left" ? "left" : "right";
      if (part === "cloth")
        return work.picked === "wrapped" ? base : pick("cloth");
      if (part === "handle-" + side) {
        if (work.picked === "wrapped") return done;
        return work.picked === "cloth"
          ? pick("wrapped")
          : hint("Pick up the folded cloth. The handle is hot.");
      }
      if (part.startsWith("handle-"))
        return hint(
          "Your partner has that side. Take the " + side + " handle.",
        );
      break;
    }
  }
  return base;
}
