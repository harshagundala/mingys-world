import { useState } from "react";
import { Download } from "lucide-react";
import { platingDesigns } from "../../server/supper/plating";
import type { PlatingState } from "../../server/supper/plating";
import type { SupperState } from "../../server/supper/rules";

function wrap(ctx: CanvasRenderingContext2D, line: string, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of line.trim().split(/\s+/)) {
    const candidate = current ? current + " " + word : word;
    if (ctx.measureText(candidate).width <= width) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = "";
    for (const letter of word) {
      if (current && ctx.measureText(current + letter).width > width) {
        lines.push(current);
        current = "";
      }
      current += letter;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawPlatter(
  ctx: CanvasRenderingContext2D,
  board: PlatingState,
  tokens: HTMLImageElement,
  y: number,
) {
  const d = platingDesigns[board.recipe];
  const x = 95,
    size = 68;
  ctx.save();
  ctx.beginPath();
  if (board.recipe === "pie")
    ctx.roundRect(x - size / 2, y - size * 0.38, size, size * 0.76, 9);
  else ctx.ellipse(x, y, size * 0.5, size * 0.45, 0, 0, 2 * Math.PI);
  ctx.fillStyle = "#fff8dd";
  ctx.fill();
  ctx.strokeStyle = "#967c53";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const spriteWidth = tokens.naturalWidth / 4;
  board.cells.forEach((cell, piece) => {
    const spot = cell === null ? null : d.positions[cell];
    if (!spot) return;
    const px = x + (spot.x / 100 - 0.5) * size,
      py = y + (spot.y / 100 - 0.5) * size * 0.84;
    ctx.drawImage(
      tokens,
      piece * spriteWidth,
      0,
      spriteWidth,
      tokens.naturalHeight,
      px - 10,
      py - 10,
      20,
      20,
    );
  });
  ctx.restore();
}

async function drawMenu(state: SupperState) {
  const canvas = document.createElement("canvas");
  canvas.width = 1160;
  canvas.height = 1600;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Menu drawing is unavailable.");
  ctx.fillStyle = "#f8edcf";
  ctx.fillRect(0, 0, 1160, 1600);
  const art = new Image();
  art.src = "/supper/departure.webp";
  try {
    await art.decode();
    // Keep the full engine inside the scenic letterhead.
    ctx.drawImage(
      art,
      0,
      art.height * 0.2,
      art.width,
      art.height * 0.5,
      0,
      0,
      1160,
      390,
    );
  } catch {
    ctx.fillStyle = "#203730";
    ctx.fillRect(0, 0, 1160, 390);
  }
  ctx.fillStyle = "#12261ecc";
  ctx.fillRect(0, 306, 1160, 84);
  ctx.fillStyle = "#fff1cb";
  ctx.font = "600 26px DM, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("THANKSGIVING  •  DINING CAR NO. 03", 580, 359);
  ctx.strokeStyle = "#927647";
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 410, 1104, 1162);
  ctx.strokeRect(37, 419, 1086, 1144);
  ctx.textAlign = "center";
  ctx.fillStyle = "#573526";
  ctx.font = "italic 42px Georgia, serif";
  ctx.fillText("Harsha & Mingy’s", 580, 488);
  ctx.fillStyle = "#213c32";
  ctx.font = "72px Fraunces, Georgia, serif";
  ctx.fillText("The Gravy Train", 580, 580);
  ctx.strokeStyle = "#b39663";
  ctx.beginPath();
  ctx.moveTo(155, 618);
  ctx.lineTo(1005, 618);
  ctx.stroke();
  const paintings = new Map<PlatingState["recipe"], HTMLImageElement>();
  await Promise.all(
    state.ledger.map(async (entry) => {
      const board = entry.arrangement;
      if (!board?.complete || !platingDesigns[board.recipe]) return;
      const img = new Image();
      img.src = "/supper/plating-" + board.recipe + ".webp";
      try {
        await img.decode();
        paintings.set(board.recipe, img);
      } catch {
        /* The printed menu also works without art. */
      }
    }),
  );
  ctx.textAlign = "left";
  let y = 678;
  for (const [i, plate] of state.ledger.entries()) {
    ctx.fillStyle = "#886644";
    ctx.font = "22px Georgia, serif";
    const painting =
      plate.arrangement && paintings.get(plate.arrangement.recipe);
    if (painting && plate.arrangement)
      drawPlatter(ctx, plate.arrangement, painting, y - 8);
    else ctx.fillText(String(i + 1).padStart(2, "0"), 82, y);
    ctx.fillStyle = "#28382a";
    ctx.font = "32px Georgia, serif";
    const dishLines = wrap(ctx, plate.dish, 715);
    dishLines.forEach((line, n) => ctx.fillText(line, 138, y + n * 35));
    ctx.textAlign = "right";
    ctx.fillStyle = "#71553c";
    ctx.font = "italic 27px Georgia, serif";
    ctx.fillText(plate.guest, 1060, y);
    ctx.textAlign = "left";
    y += Math.max(70, dishLines.length * 35 + 18);
  }
  y += 10;
  ctx.strokeStyle = "#b39663";
  ctx.beginPath();
  ctx.moveTo(80, y);
  ctx.lineTo(1080, y);
  ctx.stroke();
  y += 48;
  ctx.textAlign = "center";
  ctx.fillStyle = "#683d2d";
  ctx.font = "italic 34px Georgia, serif";
  ctx.fillText("A toast from the cooks", 580, y);
  for (const [role, wish] of state.toast.entries()) {
    const x = role ? 845 : 315;
    ctx.fillStyle = "#775a3e";
    ctx.font = "600 20px DM, sans-serif";
    ctx.fillText(role ? "MINGY" : "HARSHA", x, y + 58);
    let size = 27,
      lines: string[] = [];
    do {
      ctx.font = "italic " + size + "px Georgia, serif";
      lines = wrap(ctx, wish, 460);
      if (y + 105 + (lines.length - 1) * size * 1.2 < 1538) break;
      size -= 1;
    } while (size >= 18);
    ctx.fillStyle = "#26392f";
    lines.forEach((line, n) => ctx.fillText(line, x, y + 105 + n * size * 1.2));
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Could not save this menu.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Harsha-and-Mingy-Thanksgiving-menu.png";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export default function MenuKeepsake({ state }: { state: SupperState }) {
  const [status, setStatus] = useState(""),
    [working, setWorking] = useState(false);
  return (
    <div className="keepsake-actions">
      <button
        type="button"
        disabled={working}
        className="keepsake-download"
        onClick={async () => {
          setWorking(true);
          setStatus("");
          try {
            await drawMenu(state);
            setStatus("Menu ready to keep.");
          } catch {
            setStatus("The download didn’t finish. Try saving it again.");
          } finally {
            setWorking(false);
          }
        }}
      >
        <Download size={16} aria-hidden="true" />
        {working ? "Preparing your menu…" : "Save our supper menu"}
      </button>
      <button
        type="button"
        className="keepsake-new"
        onClick={() => {
          const next = new URL(location.href);
          next.hash = "room=" + crypto.randomUUID();
          history.pushState(null, "", next.href);
          location.reload();
        }}
      >
        Start another trip
      </button>
      {status && <span role="status">{status}</span>}
    </div>
  );
}
