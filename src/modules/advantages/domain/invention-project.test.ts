import { describe, expect, it } from "vitest";
import {
  applyInventionProjectAction,
  projectInventionForOwner,
  renewInventionUse,
  startInventionProject,
} from "./invention-project";

const input = {
  id: "project",
  ownerId: "player",
  gmId: "gm",
  recipe: {
    id: "shield",
    label: "Escudo imaginário",
    auditedPowerPointCost: 5,
  },
  method: "inventor" as const,
  rush: false,
  clock: 0,
};
describe("private invention adjudication", () => {
  it("keeps a secret flaw indistinguishable from success until construction", () => {
    const { project } = startInventionProject(input);
    const design = (total: number) =>
      applyInventionProjectAction(project, "gm", {
        kind: "complete",
        clock: 18_000,
        total,
        natural: 4,
      });
    const apparent = design(4);
    expect(apparent.flawedDesign).toBe(true);
    expect(apparent.mishapCandidate).toBe(true);
    expect(projectInventionForOwner(apparent, "player")).toEqual(
      projectInventionForOwner(design(15), "player"),
    );
    expect(() => projectInventionForOwner(apparent, "stranger")).toThrow(
      /não disponível/,
    );
    expect(() =>
      applyInventionProjectAction(apparent, "gm", {
        kind: "prepare-execution",
        clock: 17_999,
      }),
    ).toThrow(/Relógio/);
    const build = applyInventionProjectAction(apparent, "gm", {
      kind: "prepare-execution",
      clock: 18_000,
    });
    const ready = applyInventionProjectAction(build, "gm", {
      kind: "complete",
      clock: 90_000,
      total: 25,
    });
    expect(ready.phase).toBe("ready");
    expect(
      applyInventionProjectAction(ready, "gm", {
        kind: "use",
        sceneId: "scene",
      }).phase,
    ).toBe("failed");
  });
  it("lets the GM confirm time and grants only one scene, never a permanent item", () => {
    const { project, heroPointDebit } = startInventionProject({
      ...input,
      method: "ritualista",
      rush: true,
    });
    expect(heroPointDebit).toBe(1);
    const action = {
      kind: "complete",
      clock: 5,
      total: 20,
      natural: 16,
    } as const;
    expect(() =>
      applyInventionProjectAction(project, "player", action),
    ).toThrow(/mestre/);
    expect(() =>
      applyInventionProjectAction(project, "gm", { ...action, clock: 4 }),
    ).toThrow(/tempo/);
    expect(() =>
      applyInventionProjectAction(project, "gm", {
        ...action,
        natural: undefined,
      }),
    ).toThrow(/Resultado/);
    const ready = applyInventionProjectAction(project, "gm", action);
    const spent = applyInventionProjectAction(ready, "gm", {
      kind: "use",
      sceneId: "first",
    });
    expect(
      applyInventionProjectAction(spent, "gm", {
        kind: "use",
        sceneId: "first",
      }),
    ).toBe(spent);
    expect(() =>
      applyInventionProjectAction(spent, "gm", {
        kind: "use",
        sceneId: "second",
      }),
    ).toThrow(/uso disponível/);
  });
  it("renews a functioning device only with consent and a new approved scene, keeping replays inert", () => {
    const { project } = startInventionProject({ ...input, rush: true });
    const ready = applyInventionProjectAction(project, "gm", {
      kind: "complete",
      clock: 5,
      total: 20,
      natural: 16,
    });
    const spent = applyInventionProjectAction(ready, "gm", {
      kind: "use",
      sceneId: "first",
    });
    const consent = {
      ownerId: "player",
      gmId: "gm",
      approvedSceneId: "second",
    };
    expect(() =>
      renewInventionUse(spent, { ...consent, ownerId: "intruder" }),
    ).toThrow(/confirmar/);
    expect(() =>
      renewInventionUse({ ...spent, method: "ritualista" }, consent),
    ).toThrow(/dispositivo/);
    expect(() =>
      renewInventionUse({ ...spent, flawedDesign: true }, consent),
    ).toThrow(/funcionou/);
    const restored = renewInventionUse(spent, consent);
    expect(restored).toMatchObject({
      heroPointDebit: 1,
      project: {
        phase: "spent",
        usedInScene: "second",
        usedSceneIds: ["first", "second"],
      },
    });
    expect(renewInventionUse(restored.project, consent)).toEqual({
      project: restored.project,
      heroPointDebit: 0,
    });
    expect(() =>
      renewInventionUse(restored.project, {
        ...consent,
        approvedSceneId: "first",
      }),
    ).toThrow(/anterior/);
  });
});
