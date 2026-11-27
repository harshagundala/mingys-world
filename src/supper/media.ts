import { PeerMedia } from "../network/PeerMedia";
import { session } from "./session";

export const media = new PeerMedia(session);

// The first guest may already be seated when the second browser receives its
// welcome. Subsequent partner arrivals are negotiated by PeerMedia itself.
session.addEventListener("welcome", () => {
  if (session.snapshot.peer) void media.connect();
});
session.addEventListener("peer-left", () => {
  media.disconnect();
  media.remoteCamera = false;
  media.remoteMic = false;
  media.change();
});
session.addEventListener("leave", () => media.stop());
