import { PeerMedia } from "../network/PeerMedia";
import { net } from "./network";

export class Media extends PeerMedia {
  constructor() {
    super(net);
  }
}

export const media = new Media();
