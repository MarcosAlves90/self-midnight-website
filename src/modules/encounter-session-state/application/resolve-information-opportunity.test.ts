import { INITIAL_SKILLS } from "@/lib/character/skills";
import { describe, expect, it, vi } from "vitest";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { resolveInformationOpportunity, type InformationOpportunity } from "./resolve-information-opportunity";

function fixture() {
  const f = disarmFixture();
  return { character: { ...f.actor, skills: INITIAL_SKILLS
    .filter((skill) => skill.id === "INVESTIGACAO")
    .map((skill) => ({ ...skill, value: 1 })), advantages: [
    { id: "contacts", advantageId: "contatos", ranks: 1 },
    { id: "informed", advantageId: "bem_informado", ranks: 1 },
  ] }, participantId: "actor", session: f.session, encounterId: "first-map", round: 1, roll: vi.fn(() => 18) };
}

describe("Contacts and Well-Informed (Deluxe pp. 123, 134 and 141)", () => {
  it("takes one minute for the first Contacts check and requires ordinary time on follow-up", () => {
    const f = fixture();
    const request: InformationOpportunity = { method: "contacts", difficulty: 10, sceneConfirmed: true, networkAccess: true, elapsedSeconds: 60 };
    expect(() => resolveInformationOpportunity({ ...f, request: { ...request, elapsedSeconds: 59 } })).toThrow(/tempo/);
    expect(f.roll).not.toHaveBeenCalled();
    const first = resolveInformationOpportunity({ ...f, request });
    expect(first).toMatchObject({ ledger: { investigated: true }, result: { outcome: "learned", tier: "specific" } });
    expect(() => resolveInformationOpportunity({ ...f, request, prior: first.ledger })).toThrow(/primeiro/);
    expect(resolveInformationOpportunity({ ...f, prior: first.ledger, request: {
      ...request, method: "investigate", elapsedSeconds: 3600,
    } }).result.outcome).toBe("learned");
  });

  it("requires a new, GM-approved meeting for repeat Well-Informed and never invents facts", () => {
    const f = fixture();
    const request = { method: "well-informed", difficulty: 10, skill: "PERSUASAO", sceneConfirmed: true } as const;
    const first = resolveInformationOpportunity({ ...f, request });
    expect(first.result).toEqual({ outcome: "learned", total: 18, degree: 2, tier: "specific" });
    expect(() => resolveInformationOpportunity({ ...f, request: { ...request, significantTimePassed: true },
      prior: first.ledger })).toThrow(/já foi consultado/);
    expect(() => resolveInformationOpportunity({ ...f, request, encounterId: "second-map", prior: first.ledger })).toThrow(/já foi consultado/);
    expect(resolveInformationOpportunity({ ...f, request: { ...request, significantTimePassed: true },
      encounterId: "second-map", prior: first.ledger }).ledger.wellInformed?.encounterId).toBe("second-map");
  });
});
