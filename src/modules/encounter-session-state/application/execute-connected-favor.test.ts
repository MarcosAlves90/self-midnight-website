import { describe, expect, it, vi } from "vitest";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeConnectedFavor, type ConnectedFavorCommand } from "./execute-connected-favor";

const base = { type: "connected-favor", expectedVersion: 3, participantId: "actor", contactId: "holder",
  sufficientSceneTime: true, establishedContact: true } as const;
const rollCommand = { ...base, method: "persuasion", difficulty: 10 } as const satisfies ConnectedFavorCommand;
const automatic = { ...base, method: "hero-point", playerAuthorized: true } as const satisfies ConnectedFavorCommand;
const advantage = { id: "connected", advantageId: "conectado", ranks: 1 };

describe("Connected (Deluxe p. 134)", () => {
  it("resolves real Persuasion and does not supply resources or spend points", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const result = executeConnectedFavor(f.encounter, f.session, rollCommand, actor, f.holder, () => 12);
    expect(result.encounter.lastConnectedFavor).toMatchObject({ contactId: "holder", outcome: "secured", total: 12 });
    expect(result.session).toBe(f.session);
    expect(result.encounter.participants).toBe(f.encounter.participants);
    expect(executeConnectedFavor(f.encounter, f.session,
      { ...rollCommand, difficulty: 25 }, actor, f.holder, () => 12).encounter.lastConnectedFavor)
      .toMatchObject({ outcome: "failed", total: 12 });
  });

  it("spends exactly one real point only after confirmation and never rolls for that option", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const dice = vi.fn();
    const result = executeConnectedFavor(f.encounter, f.session, automatic, actor, f.holder, dice);
    expect(result.session.participants.actor.heroPoints).toBe(f.session.participants.actor.heroPoints - 1);
    expect(result.encounter.lastConnectedFavor).toMatchObject({ outcome: "secured", method: "hero-point" });
    expect(() => executeConnectedFavor(f.encounter, result.session, automatic, actor, f.holder, dice)).toThrow(/balance/);
    expect(dice).not.toHaveBeenCalled();
  });

  it("rejects fabricated contacts, absent advantages and non-confirmed consent", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const dice = vi.fn();
    expect(() => executeConnectedFavor(f.encounter, f.session, rollCommand, f.actor, f.holder, dice)).toThrow(/vantagem/);
    expect(() => executeConnectedFavor(f.encounter, f.session, rollCommand, actor, { ...f.holder, userId: "other" }, dice)).toThrow(/registrado/);
    expect(() => executeConnectedFavor(f.encounter, f.session,
      { ...automatic, playerAuthorized: false as true }, actor, f.holder, dice)).toThrow(/autorizar/);
    expect(dice).not.toHaveBeenCalled();
  });
});
