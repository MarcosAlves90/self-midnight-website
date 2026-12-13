export const CANVAS_MENU_HOLD_MS = 550;
const HOLD_MOTION_PX = 3;
const SUPPRESSION_MS = 700;

export type MenuContact = {
  id: number;
  x: number;
  y: number;
  type: string;
  primary: boolean;
  button: number;
};
type HeldContact = MenuContact & { openedAt: number };

export function createCanvasMenuGesture() {
  let candidate: { contact: MenuContact; timer: ReturnType<typeof setTimeout> } | undefined;
  let currentTouch: MenuContact | undefined;
  let lastTouch: HeldContact | undefined;
  let held: HeldContact | undefined;
  const near = (a: { x: number; y: number }, b: { x: number; y: number }, radius: number) =>
    Math.hypot(a.x - b.x, a.y - b.y) < radius;

  function clearCandidate() {
    if (candidate) clearTimeout(candidate.timer);
    candidate = undefined;
  }
  function reset() {
    clearCandidate();
    currentTouch = undefined;
    lastTouch = undefined;
    held = undefined;
  }

  function releasedNearHold(input: { x: number; y: number; id?: number }) {
    return !!held && Date.now() - held.openedAt < SUPPRESSION_MS &&
      (input.id == null || input.id <= 0 || input.id === held.id) && near(held, input, 16);
  }

  return {
    begin(contact: MenuContact, open: (contact: MenuContact) => boolean) {
      if (contact.type !== "touch" || !contact.primary || contact.button !== 0) return;
      clearCandidate();
      currentTouch = contact;
      held = undefined;
      const timer = setTimeout(() => {
        if (candidate?.contact !== contact) return;
        candidate = undefined;
        if (open(contact)) held = { ...contact, openedAt: Date.now() };
      }, CANVAS_MENU_HOLD_MS);
      candidate = { contact, timer };
    },
    observeDown(contact: MenuContact) {
      if (currentTouch && currentTouch.id !== contact.id) clearCandidate();
      if (contact.type === "mouse") {
        held = undefined;
        if (contact.button === 2) lastTouch = undefined;
      }
    },
    move(contact: Pick<MenuContact, "id" | "x" | "y">) {
      if (candidate?.contact.id === contact.id && !near(candidate.contact, contact, HOLD_MOTION_PX)) clearCandidate();
    },
    end(id: number) {
      if (held?.id === id) held.openedAt = Date.now();
      if (candidate?.contact.id === id) clearCandidate();
      if (currentTouch?.id === id) {
        lastTouch = { ...currentTouch, openedAt: Date.now() };
        currentTouch = undefined;
      }
    },
    suppressNativeContext(input: { x: number; y: number; type?: string; firesTouchEvents?: boolean }) {
      if (input.type === "touch" || input.firesTouchEvents === true) return true;
      if (input.type === "mouse" || input.firesTouchEvents === false) return false;
      return !!((currentTouch && near(currentTouch, input, 16)) ||
        (lastTouch && Date.now() - lastTouch.openedAt < SUPPRESSION_MS && near(lastTouch, input, 16)));
    },
    suppressReleaseFocus(input: { x: number; y: number; firesTouchEvents?: boolean }) {
      return input.firesTouchEvents !== false && releasedNearHold(input);
    },
    suppressReleaseClick(input: { x: number; y: number; id?: number; detail: number }) {
      if (!input.detail || !releasedNearHold(input)) return false;
      held = undefined;
      return true;
    },
    reset,
  };
}
