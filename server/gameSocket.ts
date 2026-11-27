import type { IncomingMessage } from "node:http";
import type WebSocket from "ws";
import { attachSocket } from "./hub.ts";
import { attachAutumn } from "./autumn/hub.ts";
import { attachSupper } from "./supper/hub.ts";

export function attachGameSocket(ws: WebSocket, request: IncomingMessage) {
  const game = new URL(request.url || "/", "http://localhost").searchParams.get(
    "game",
  );
  if (game === "supper") attachSupper(ws);
  else if (game === "autumn") attachAutumn(ws);
  else attachSocket(ws, request);
}
