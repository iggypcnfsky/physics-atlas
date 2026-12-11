import { ENERGY_RIGID_RENDERERS } from "./scenes-energy-rigid";
import { FLUIDS_THERMO_RENDERERS } from "./scenes-fluids-thermo";
import { KINEMATICS_DYNAMICS_RENDERERS } from "./scenes-kinematics-dynamics";
import { type SceneDrawContext, type SceneRenderer } from "./primitives";
import { WAVES_EM_RENDERERS } from "./scenes-waves-em";

export type { SceneDrawContext, SceneRenderer };

export const FORMULA_SCENE_RENDERERS: Record<string, SceneRenderer> = {
  ...KINEMATICS_DYNAMICS_RENDERERS,
  ...ENERGY_RIGID_RENDERERS,
  ...FLUIDS_THERMO_RENDERERS,
  ...WAVES_EM_RENDERERS,
};

export function renderFormulaScene(
  formulaId: string,
  dc: SceneDrawContext
): void {
  const renderer =
    FORMULA_SCENE_RENDERERS[formulaId] ??
    KINEMATICS_DYNAMICS_RENDERERS["kin-uniform"];
  renderer(dc);
}
