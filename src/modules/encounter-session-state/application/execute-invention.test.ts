import { describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { EFFECTS } from "@/lib/powers/effects";
import { COMMON_EXTRAS, COMMON_FLAWS } from "@/lib/powers/modifiers";
import type { Power } from "@/modules/powers/domain/types";
import { applySessionEvent } from "@/modules/session-state";
import {
  applyInventionCommand,
  type InventionContext,
} from "./execute-invention";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const immunity = EFFECTS.find(({ id }) => id === "imunidade")!;
const removable = COMMON_FLAWS.find(({ id }) => id === "removivel")!;
const technology = {
  ...INITIAL_SKILLS.find(({ id }) => id === "TECNOLOGIA")!,
  value: 12,
};
const magic = {
  ...INITIAL_SKILLS.find(({ id }) => id === "ESPECIALIDADE")!,
  id: "magic-id",
  parentId: "ESPECIALIDADE",
  name: "Especialidade: Magia",
  specialization: "Magia",
  isTemplate: false,
  value: 5,
};
const template: Power = {
  id: "prototype",
  name: "Proteção arcana",
  effects: [immunity],
  descriptors: ["arcano"],
  rank: 5,
  modifiers: [
    { id: "removable", modifierId: "removivel", modifier: removable },
  ],
};
const base = { id: "project", powerId: "prototype", clock: 3 };
function fixture(): InventionContext {
  const { encounter, session: initial, actor } = disarmFixture();
  const session = applySessionEvent(initial, {
    type: "grant-hero-point",
    participantId: "actor",
    occurrenceId: "grant",
    reason: "Fictional task",
    source: "act-of-heroism",
  }).state;
  return {
    encounter,
    session,
    actorId: "actor",
    sceneId: "scene-1",
    gmId: "gm",
    actorUid: "gm",
    recipeTemplate: template,
    sheet: {
      ...actor,
      skills: [technology, magic],
      advantages: ["inventor", "artifice", "ritualista"].map((id) => ({
        id,
        advantageId: id,
        ranks: 1,
      })),
    },
  };
}

describe("authoritative invention workflow", () => {
  it("audits a utility recipe above PL without confusing it with a no-roll Area attack", () => {
    const ctx = fixture();
    const pl = ctx.sheet.status.powerLevel;
    const quickness = EFFECTS.find(({ id }) => id === "rapidez")!;
    const damage = EFFECTS.find(({ id }) => id === "dano")!;
    const area = COMMON_EXTRAS.find(({ id }) => id === "area")!;
    const recipe = { ...template, effects: [quickness], rank: pl + 1, modifiers: [] };
    const design = { action: "design", ...base, method: "artifice" } as const;
    const dice = vi.fn(() => 14);
    expect(applyInventionCommand({ ...ctx, recipeTemplate: recipe }, null, design, dice)
      .ledger.build.rank).toBe(pl + 1);
    expect(() => applyInventionCommand({
      ...ctx,
      recipeTemplate: { ...recipe, effects: [damage], modifiers: [
        { id: "area", modifierId: area.id, modifier: area },
      ] },
    }, null, design, dice)).toThrow(/limite de nível/);
    expect(dice).not.toHaveBeenCalled();
  });

  it.each(["criar", "teleporte", "transformacao", "deflexao"])(
    "preserves ordinary %s recipes without certifying their later use",
    (id) => {
      const ctx = fixture();
      const level = ctx.sheet.status.powerLevel;
      const recipe = { ...template, effects: [EFFECTS.find((effect) => effect.id === id)!], rank: level, modifiers: [] };
      const design = { action: "design", ...base, method: "artifice" } as const;
      const dice = vi.fn(() => 12);
      expect(applyInventionCommand({ ...ctx, recipeTemplate: recipe }, null, design, dice).ledger.build.rank).toBe(level);
      expect(() => applyInventionCommand({
        ...ctx, recipeTemplate: { ...recipe, rank: level + 1 },
      }, null, design, dice)).toThrow(/auditar o limite/);
      expect(dice).not.toHaveBeenCalled();
    },
  );

  it("freezes the actual GM library power without Removable, uses the appropriate trained skill and confirms work before dice", () => {
    const ctx = fixture();
    const dice = vi.fn(() => 14);
    const { ledger } = applyInventionCommand(
      ctx,
      null,
      { action: "design", ...base, method: "artifice" },
      dice,
    );
    expect(ledger.project.recipe.auditedPowerPointCost).toBe(5);
    expect(ledger.project.plan).toMatchObject({
      difficulty: 15,
      checkSkill: "expertise-magic",
      work: { amount: 18_000 },
    });
    expect(ledger.build).not.toBe(template);
    expect(() =>
      applyInventionCommand(
        ctx,
        ledger,
        { action: "complete", clock: 18_002, rollMode: "rolled" },
        dice,
      ),
    ).toThrow(/tempo/);
    const notMagic = {
      ...ctx,
      sheet: {
        ...ctx.sheet,
        skills: [technology, { ...magic, specialization: "Direito" }],
      },
    };
    expect(() =>
      applyInventionCommand(
        notMagic,
        ledger,
        { action: "complete", clock: 18_003, rollMode: "rolled" },
        dice,
      ),
    ).toThrow(/Magia/);
    expect(dice).not.toHaveBeenCalled();
    const design = applyInventionCommand(
      ctx,
      ledger,
      { action: "complete", clock: 18_003, rollMode: "rolled" },
      dice,
    );
    expect(design.ledger.project.phase).toBe("appears-designed");
    expect(dice).toHaveBeenCalledTimes(1);
    const execution = applyInventionCommand(
      ctx,
      design.ledger,
      { action: "prepare-execution", clock: 18_003 },
      dice,
    );
    expect(execution.ledger.project.plan.work.amount).toBe(72_000);
  });

  it("debits once upon the owner accepting a GM's exact rush offer and uses server encounter rounds", () => {
    const ctx = fixture();
    const dice = vi.fn(() => 20);
    const { ledger, session } = applyInventionCommand(
      ctx,
      null,
      { action: "approve-rush", ...base, method: "inventor" },
      dice,
    );
    expect(session).toBe(ctx.session);
    expect(() =>
      applyInventionCommand(ctx, ledger, { action: "accept-rush" }, dice),
    ).toThrow(/dono/);
    const paid = applyInventionCommand(
      { ...ctx, actorUid: "actor" },
      ledger,
      { action: "accept-rush" },
      dice,
    );
    expect(paid.session.participants.actor.heroPoints).toBe(
      ctx.session.participants.actor.heroPoints - 1,
    );
    expect(paid.ledger.project.clock).toBe(ctx.encounter.round);
    const owner = { ...ctx, actorUid: "actor", session: paid.session };
    expect(
      applyInventionCommand(owner, paid.ledger, { action: "accept-rush" }, dice)
        .session,
    ).toBe(paid.session);
    const finishedRound = paid.ledger.project.clock + 5;
    expect(() =>
      applyInventionCommand(
        ctx,
        paid.ledger,
        { action: "complete", clock: finishedRound, rollMode: "rolled" },
        dice,
      ),
    ).toThrow(/rodadas/);
    const gm = {
      ...ctx,
      session: paid.session,
      encounter: { ...ctx.encounter, round: finishedRound },
    };
    expect(() =>
      applyInventionCommand(
        gm,
        paid.ledger,
        { action: "complete", clock: finishedRound, rollMode: "routine" },
        dice,
      ),
    ).toThrow(/rotina/);
    expect(dice).not.toHaveBeenCalled();
    const built = applyInventionCommand(
      gm,
      paid.ledger,
      { action: "complete", clock: finishedRound, rollMode: "rolled" },
      dice,
    );
    expect(built.ledger.project.phase).toBe("ready");
    const consumed = applyInventionCommand(
      gm,
      built.ledger,
      { action: "use" },
      dice,
    );
    expect(consumed.ledger.project.usedInScene).toBe("scene-1");
  });

  it("requires the live advantage and does not consume another member's Hero Points", () => {
    const ctx = fixture();
    const dice = vi.fn();
    const missing = { ...ctx, sheet: { ...ctx.sheet, advantages: [] } };
    expect(() =>
      applyInventionCommand(
        missing,
        null,
        { action: "design", ...base, method: "ritualista" },
        dice,
      ),
    ).toThrow(/vantagem/);
    const draft = applyInventionCommand(
      ctx,
      null,
      { action: "approve-rush", ...base, method: "ritualista" },
      dice,
    );
    expect(() =>
      applyInventionCommand(
        { ...ctx, sceneId: "scene-2", actorUid: "actor" },
        draft.ledger,
        { action: "accept-rush" },
        dice,
      ),
    ).toThrow(/nesta cena/);
    expect(() =>
      applyInventionCommand(
        { ...ctx, actorId: "holder", actorUid: "holder" },
        draft.ledger,
        { action: "accept-rush" },
        dice,
      ),
    ).toThrow(/ficha real/);
    expect(ctx.session.participants.holder.heroPoints).toBe(
      draft.session.participants.holder.heroPoints,
    );
    expect(dice).not.toHaveBeenCalled();
  });
});
