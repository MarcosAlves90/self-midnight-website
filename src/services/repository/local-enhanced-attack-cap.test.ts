/* @vitest-environment jsdom */
import { afterEach, expect, it, vi } from "vitest";
import { activateProjectedDexterity, enhancedAttackCapFixture } from "@/modules/encounter-session-state/application/enhanced-attack-cap.fixture";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  resetLocalEncounterRepositoryForTests();
});

it.each([{ rank: 5 }, { rank: 4 }, { rank: 4, useSpecialty: true }, { rank: 5, useSpecialty: true }])("checks purchased attack $rank (linked: $useSpecialty) before the local session can persist Enhanced DES", async ({ rank, useSpecialty }) => {
  const { actor, holder, record } = enhancedAttackCapFixture(rank);
  if (useSpecialty) {
    actor.advantages = [];
    actor.skills = [{ id: "solar", name: "Solar", specialization: "Solar", parentId: "COMBATE_DISTANCIA", attribute: "DES", value: rank }];
    actor.powers[1].effectOptions = { dano: { attackProfileSkillId: "solar" } };
  }
  const owner = "local-actor-" + rank;
  actor.userId = owner;
  record.participantUserIds = [owner, "holder"];
  record.state = { ...record.state, participants: { ...record.state.participants,
    actor: { ...record.state.participants.actor, userId: owner },
  } };
  localStorage.setItem("midnight-local-characters:" + owner, JSON.stringify([actor]));
  localStorage.setItem("midnight-local-characters:holder", JSON.stringify([holder]));
  localStorage.setItem("midnight-local-encounters", JSON.stringify([record]));
  const repo = new LocalEncounterRepository("admin", true);
  const result = repo.applyEvent(record.id, activateProjectedDexterity);
  if (rank === 5) {
    await expect(result).rejects.toThrow(/Nível de Poder de um ataque direto/);
    expect(JSON.parse(localStorage.getItem("midnight-local-encounters")!)[0].version).toBe(4);
  } else {
    const updated = await result;
    expect(updated.version).toBe(5);
    expect(getEnhancedTraitRank(updated.session!, "actor", "ability", "DES")).toBe(1);
    expect(JSON.parse(localStorage.getItem("midnight-local-encounters")!)[0].version).toBe(5);
    vi.spyOn(Math, "random").mockReturnValue(0.56);
    const attack = await new LocalEncounterRepository(owner, false).executeDamageAttack(record.id, {
      powerId: "blast", effectId: "dano", targetId: "holder",
    });
    expect(attack.summary).toMatchObject({ attackTotal: 22 });
  }
});
