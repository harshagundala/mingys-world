import type { Food, Tactile } from "../../server/supper/menu";
import type { SupperControl } from "../../server/supper/rules";
import KitchenBoard from "./KitchenBoard";
import ServiceTool from "./ServiceTool";

export function isGalleyTool(control: SupperControl) {
  return ["chop", "stir", "pour", "knead", "flip", "stamp", "pass"].includes(
    control.kind,
  );
}
export function GameCue(detail: string) {
  window.dispatchEvent(new CustomEvent("supper:cue", { detail }));
}
export type GalleyProps = {
  control: SupperControl;
  food: Food;
  draftKey: string;
  disabled: boolean;
  simple: boolean;
  onComplete: (quality: number) => void;
  artSurface?: HTMLElement | null;
};
export default function GalleyTool(props: GalleyProps) {
  const { control, food, draftKey, disabled, simple, onComplete } = props;
  if (control.kind === "stamp" || control.kind === "pass")
    return <ServiceTool {...props} />;
  return (
    <KitchenBoard
      kind={control.kind as Tactile}
      actionKey={control.key}
      food={food}
      label={control.label}
      draftKey={draftKey}
      disabled={disabled}
      simple={simple}
      onComplete={onComplete}
    />
  );
}
