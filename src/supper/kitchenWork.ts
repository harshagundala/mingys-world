import type { Food, Tactile } from "../../server/supper/menu";

export type CookingDraft = {
  cuts: number[];
  folds: number;
  stirs: number;
  portions: [number, number];
  browned: boolean[];
  selected: number | null;
  slips: number;
};

export const chopIngredients: Partial<Record<Food, [string, string]>> = {
  potatoes: ["chives", "chives"],
  soup: ["ginger", "ginger"],
  stuffing: ["chestnuts", "chestnuts"],
  beans: ["green-beans", "beans"],
  roast: ["rosemary", "rosemary"],
};

export function portionPlan(food: Food, finishing: boolean) {
  if (food === "soup")
    return {
      liquid: "Squash soup",
      cups: ["Pip’s flask", "Tasting cup"],
      goals: [3, 1],
    };
  if (food === "tart")
    return {
      liquid: "Pear glaze",
      cups: ["Tart center", "Pastry rim"],
      goals: [2, 1],
    };
  if (food === "roast" && finishing)
    return {
      liquid: "Pan gravy",
      cups: ["Serving dish", "Gravy boat"],
      goals: [3, 2],
    };
  if (food === "roast")
    return {
      liquid: "Stock",
      cups: ["Dutch oven", "Reserve jug"],
      goals: [3, 1],
    };
  if (food === "pie")
    return {
      liquid: "Melted butter",
      cups: ["Near stone", "Far stone"],
      goals: [2, 2],
    };
  return {
    liquid: "Basting butter",
    cups: ["Griddle center", "Crisp corner"],
    goals: [2, 1],
  };
}

export function freshCookingDraft(food: Food): CookingDraft {
  const firstBrown =
    food === "beans" ? 2 : food === "pie" ? 3 : food === "stuffing" ? 1 : 0;
  return {
    cuts: [],
    folds: 0,
    stirs: 0,
    portions: [0, 0],
    selected: null,
    browned: [0, 1, 2, 3].map((i) => i === firstBrown),
    slips: 0,
  };
}

type Result = { draft: CookingDraft; complete: boolean; hint: string };
export function workPiece(
  kind: Tactile,
  food: Food,
  finishing: boolean,
  draft: CookingDraft,
  part: string,
): Result {
  const result = (next = draft, complete = false, hint = "") => ({
    draft: next,
    complete,
    hint,
  });
  const retry = (hint: string) =>
    result({ ...draft, slips: Math.min(3, draft.slips + 1) }, false, hint);
  const [target, raw] = part.split("-");
  const n = raw !== undefined && /^\d$/.test(raw) ? Number(raw) : -1;
  switch (kind) {
    case "chop": {
      if (target !== "cut" || n < 0 || n > 2 || draft.cuts.includes(n))
        return result();
      const cuts = [...draft.cuts, n];
      return result({ ...draft, cuts }, cuts.length === 3);
    }
    case "knead": {
      if (target === "fold" && n >= 0 && n < 3) {
        if (n < draft.folds) return result();
        if (n !== draft.folds)
          return retry("Pick up the edge marked with the next fold.");
        return result({ ...draft, selected: n });
      }
      if (target !== "center") return result();
      if (draft.selected !== draft.folds)
        return result(
          draft,
          false,
          "Lift the marked edge before pressing the center.",
        );
      const folds = draft.folds + 1;
      return result({ ...draft, folds, selected: null }, folds === 3);
    }
    case "stir": {
      if (target !== "stir" || n < 0 || n > 3 || n < draft.stirs)
        return result();
      if (n !== draft.stirs)
        return retry("Collect the fleck with the little spoon first.");
      return result({ ...draft, stirs: n + 1 }, n === 3);
    }
    case "pour": {
      if (target === "ladle" && (n === 1 || n === 2))
        return result({ ...draft, selected: n });
      if (target !== "vessel" || (n !== 0 && n !== 1)) return result();
      if (!draft.selected)
        return result(
          draft,
          false,
          "Pick up a ladle, then choose where to pour.",
        );
      const { goals } = portionPlan(food, finishing);
      if (draft.portions[n] + draft.selected > goals[n])
        return retry(
          "That ladle is too big for the space left. Try the smaller ladle.",
        );
      const portions: [number, number] = [...draft.portions];
      portions[n] += draft.selected;
      return result(
        { ...draft, portions, selected: null },
        portions.every((amount, i) => amount === goals[i]),
      );
    }
    case "flip": {
      if (target === "piece" && n >= 0 && n < 4) {
        const browned = draft.browned.map((golden, i) =>
          i === n ? !golden : golden,
        );
        return result({ ...draft, browned });
      }
      if (target === "lift")
        return draft.browned.every(Boolean)
          ? result(draft, true)
          : retry(
              "There’s still a pale side showing. Turn it once before plating.",
            );
      return result();
    }
  }
}
