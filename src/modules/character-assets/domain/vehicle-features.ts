import { quoteVehicleConstruction } from "./vehicle-construction";
import type { EquipmentVehicleProfile } from "./types";

export const REMOTE_CONTROL_VEHICLE_FEATURE = "Remote Control";

/**
 * M&M vehicle features are free-form strings in character sheets. Match the
 * canonical feature name exactly while tolerating case and surrounding space.
 */
export function hasRemoteControlVehicleFeature(
  profile: EquipmentVehicleProfile,
): boolean {
  if (Object.hasOwn(profile, "construction")) {
    const quote = quoteVehicleConstruction(profile);
    return quote.status === "priced" && quote.features.some(({ id, resolution }) => id === "remote-control" && resolution === "automatic");
  }
  return (
    profile.features?.some(
      (feature) =>
        typeof feature === "string" &&
        feature.trim().toLowerCase() ===
          REMOTE_CONTROL_VEHICLE_FEATURE.toLowerCase(),
    ) ?? false
  );
}
