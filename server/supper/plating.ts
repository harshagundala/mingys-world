import type { Food } from "./menu.ts";

export type PlatingRecipe = "pie" | "stuffing" | "tart";
type Seat = 0 | 1;
type Four<T> = [T, T, T, T];
export type PlatingState = {
  recipe: PlatingRecipe;
  pantry: Seat;
  cells: Four<number | null>;
  complete: boolean;
};
export type PlatingMove = { piece: number; cell: number };
type Position = { name: string; x: number; y: number };
type Design = {
  name: string;
  request: string;
  pieces: Four<string>;
  positions: Position[];
  rules: [string, string];
  layouts: Four<number>[];
};

function clockFace(count: number): Position[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i * 2 * Math.PI) / count;
    return {
      name:
        count === 6
          ? [
              "12 o’clock",
              "2 o’clock",
              "4 o’clock",
              "6 o’clock",
              "8 o’clock",
              "10 o’clock",
            ][i]
          : [
              "North",
              "Northeast",
              "East",
              "Southeast",
              "South",
              "Southwest",
              "West",
              "Northwest",
            ][i],
      x: 50 + Math.sin(angle) * 32,
      y: 50 - Math.cos(angle) * 34,
    };
  });
}
// The two cooks can exchange the identity of their ingredients. A guest cares
// about the composition as a whole rather than one predetermined set of holes.
function layoutsFrom(patterns: number[][]): Four<number>[] {
  return patterns.flatMap(
    ([a, b, c, d]) =>
      [
        [a, b, c, d],
        [b, a, c, d],
        [a, b, d, c],
        [b, a, d, c],
      ] as Four<number>[],
  );
}
export const platingDesigns: Record<PlatingRecipe, Design> = {
  pie: {
    name: "The bridge keeper’s tin",
    request:
      "“There’s a key the size of my paw. It rides in the middle. The little pies go low, with something from the garden above each.”",
    pieces: ["Orange curl", "Thyme sprig", "Crescent pie", "Lattice pie"],
    positions: Array.from({ length: 6 }, (_, i) => ({
      name: (i < 3 ? "Upper " : "Lower ") + ["left", "middle", "right"][i % 3],
      x: [21, 50, 79][i % 3],
      y: i < 3 ? 28 : 72,
    })),
    rules: [
      "Garnishes in the two upper corners",
      "Pies in the two lower corners",
    ],
    layouts: layoutsFrom([[0, 2, 3, 5]]),
  },
  stuffing: {
    name: "The night watch compass",
    request:
      "“Set the two crisp corners across from one another. A sage leaf and a chestnut cluster go one notch clockwise from the corners.”",
    pieces: ["Sage leaf", "Chestnut cluster", "Crisp corner", "Herbed corner"],
    positions: clockFace(6),
    rules: [
      "Stuffing corners opposite each other",
      "One garnish clockwise of each corner",
    ],
    layouts: layoutsFrom(
      Array.from({ length: 3 }, (_, i) => [(i + 1) % 6, (i + 4) % 6, i, i + 3]),
    ),
  },
  tart: {
    name: "The baker’s crescent",
    request:
      "“I always tucked two pear fans side by side. A bit of cream and mint, one at either end, and the crescent’s yours.”",
    pieces: ["Cream rosette", "Mint tip", "Golden pear fan", "Red pear fan"],
    positions: clockFace(8),
    rules: ["Pear fans side by side", "Cream and mint just outside the fans"],
    layouts: layoutsFrom(
      Array.from({ length: 8 }, (_, i) => [
        (i + 7) % 8,
        (i + 2) % 8,
        i,
        (i + 1) % 8,
      ]),
    ),
  },
};

export function createPlating(
  food: Food,
  pantry: Seat,
): PlatingState | undefined {
  if (food !== "pie" && food !== "tart" && food !== "stuffing")
    return undefined;
  return {
    recipe: food,
    pantry,
    cells: [null, null, null, null],
    complete: false,
  };
}

export function normalizePlating(
  raw: unknown,
  food: Food,
  pantry: Seat,
): PlatingState | undefined {
  if (!raw || typeof raw !== "object") return undefined; // A pre-update course can already be at the hatch.
  const fresh = createPlating(food, pantry);
  if (!fresh) return undefined;
  const data = raw as Partial<PlatingState>;
  if (data.recipe !== food || !Array.isArray(data.cells)) return fresh;
  const count = platingDesigns[fresh.recipe].positions.length;
  data.cells.slice(0, 4).forEach((n, i) => {
    if (
      typeof n === "number" &&
      Number.isInteger(n) &&
      n >= 0 &&
      n < count &&
      !fresh.cells.includes(n)
    )
      fresh.cells[i] = n;
  });
  fresh.complete = platingChecks(fresh).every(Boolean);
  return fresh;
}
export function platingChecks(board: PlatingState): [boolean, boolean] {
  const [a, b, c, d] = board.cells;
  const at = (u: number | null, v: number | null, x: number, y: number) =>
    (u === x && v === y) || (u === y && v === x);
  if (board.recipe === "pie") return [at(a, b, 0, 2), at(c, d, 3, 5)];
  const layouts = platingDesigns[board.recipe].layouts;
  return [
    layouts.some((p) => p[2] === c && p[3] === d),
    layouts.some((p) => board.cells.every((n, i) => n === p[i])),
  ];
}
export function ownedPieces(board: PlatingState, role: Seat) {
  return role === board.pantry ? [0, 1] : [2, 3];
}
export function platingMoves(board: PlatingState, role: Seat): PlatingMove[] {
  if (board.complete) return [];
  return ownedPieces(board, role).flatMap((piece) => {
    const empty = platingDesigns[board.recipe].positions.flatMap((_, cell) =>
      board.cells.includes(cell) ? [] : [{ piece, cell }],
    );
    if (board.cells[piece] !== null) empty.push({ piece, cell: -1 });
    return empty;
  });
}
export function placeFood(
  board: PlatingState,
  role: Seat,
  move: PlatingMove,
): PlatingState {
  if (
    !platingMoves(board, role).some(
      (m) => m.piece === move.piece && m.cell === move.cell,
    )
  )
    return board;
  const cells: Four<number | null> = [...board.cells];
  cells[move.piece] = move.cell === -1 ? null : move.cell;
  const next = { ...board, cells };
  next.complete = platingChecks(next).every(Boolean);
  return next;
}
// A tracing-paper serving plan adapts to the choices already made on the plate.
export function servingPlan(board: PlatingState) {
  const designs = platingDesigns[board.recipe].layouts;
  const score = (layout: Four<number>) =>
    layout.reduce((n, cell, i) => n + Number(cell === board.cells[i]), 0);
  return designs.reduce((best, layout) =>
    score(layout) > score(best) ? layout : best,
  );
}
export function platingHint(
  board: PlatingState,
  role: Seat,
): PlatingMove | null {
  if (board.complete) return null;
  const plan = servingPlan(board),
    owned = ownedPieces(board, role);
  for (const piece of owned) {
    const cell = plan[piece];
    if (!board.cells.includes(cell)) return { piece, cell };
  }
  // If a spot in the plan is occupied, the cook who owns that food can lift it.
  const piece = owned.find(
    (i) => board.cells[i] !== null && board.cells[i] !== plan[i],
  );
  return piece === undefined ? null : { piece, cell: -1 };
}
