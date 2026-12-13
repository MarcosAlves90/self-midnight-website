// Presentation time only. Receipt eligibility and freshness are independent.
export const DICE_MOTION_MS = 1_000;
export const DICE_READING_MS = 2_000;
export const DICE_STAGE_TIMEOUT_MS = DICE_MOTION_MS + DICE_READING_MS + 1_000;

export type TabletopDiceStageProps = {
  faces: readonly number[];
  /** Called by the renderer after it paints the final faces. */
  onSettled?: () => void;
};
