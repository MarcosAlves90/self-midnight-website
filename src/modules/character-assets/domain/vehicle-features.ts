import type { EquipmentVehicleProfile } from "./types";

export const REMOTE_CONTROL_VEHICLE_FEATURE = "Remote Control";

/**
 * M&M vehicle features are free-form strings in character sheets. Match the
 * canonical feature name exactly while tolerating case and surrounding space.
 */
export function hasRemoteControlVehicleFeature(
  profile: EquipmentVehicleProfile,
): boolean {
  return (
    profile.features?.some(
      (feature) =>
        typeof feature === "string" &&
        feature.trim().toLowerCase() ===
          REMOTE_CONTROL_VEHICLE_FEATURE.toLowerCase(),
    ) ?? false
  );
}
