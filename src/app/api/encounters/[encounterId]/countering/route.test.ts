import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  sheets: new Map<string, CharacterDocument>(),
  authority: new Map<string, Record<string, unknown>>(),
  tokenToUser: vi.fn(),
  write: vi.fn(),
  roll: vi.fn(() => 20),
}));
vi.mock("node:crypto", async (original) => ({
  ...(await original<typeof import("node:crypto")>()),
  randomInt: mock.roll,
}));
type MockRef = ReturnType<typeof makeRef>;
function makeRef(path: string) {
  return {
    path,
    collection: (name: string) => ({
      doc: (id: string): MockRef => makeRef(path + "/" + name + "/" + id),
    }),
    get: async () => {
      const data = path.startsWith("privateAccountErasureLocks/") ? undefined
        : path === "encounters/arena" ? mock.data
        : mock.authority.get(path) ?? mock.sheets.get(path);
      return {
        id: path.split("/").at(-1),
        exists: data !== undefined,
        data: () => data,
      };
    },
  };
}
vi.mock("@/lib/firebaseAdmin", () => ({
  verifyIdToken: mock.tokenToUser,
  getAdminAuth: () => ({ getUser: async (uid: string) => ({ uid, customClaims: { admin: uid === "gm" } }) }),
  getAdminDb: () => ({
    collection: (name: string) => ({
      doc: (id: string) => makeRef(name + "/" + id),
    }),
    runTransaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        get: async (ref: MockRef) => ref.get(),
        getAll: (...refs: MockRef[]) => Promise.all(refs.map((ref) => ref.get())),
        set: (ref: MockRef, data: Record<string, unknown>) => mock.authority.set(ref.path, data),
        delete: (ref: MockRef) => mock.authority.delete(ref.path),
        update: mock.write,
      }),
  }),
}));
vi.mock("@/lib/mappers/character-mapper", () => ({
  mapFirestoreToCharacter: (_id: string, data: CharacterDocument) => data,
}));

import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { POST as postEvent } from "../events/route";
import { resistanceCharacter } from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { POST as postDamage } from "../damage/route";
import { POST as recoverDamage } from "../recover-damage/route";
import { createAfflictionRecoverySchedule } from "@/modules/power-uses";
import { selectStaticArray } from "@/modules/power-uses/domain/static-alternate-effects";
import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers";
import { GET, POST } from "./route";

const context = { params: Promise.resolve({ encounterId: "arena" }) };
const input = {
  id: "attempt-1",
  counter: { participantId: "hero", powerId: "water", effectId: "dano" },
  source: { participantId: "enemy", powerId: "fire", effectId: "aflicao" },
  subjectId: "hero",
};
const post = (token: string | null, body: unknown) =>
  POST(
    new Request("https://midnight.invalid/api/encounters/arena/countering", {
      method: "POST",
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      body: JSON.stringify(body),
    }),
    context,
  );

describe("Countering HTTP authority", () => {
  beforeEach(() => {
    mock.tokenToUser.mockImplementation(async (token: string) => ({
      uid: token,
      admin: token === "gm",
    }));
    mock.roll.mockClear();
    mock.sheets.clear();
    mock.authority.clear();
    mock.write
      .mockReset()
      .mockImplementation((_ref, patch: Record<string, unknown>) => {
        mock.data = JSON.parse(JSON.stringify({ ...mock.data, ...patch }));
      });
    mock.data = {
      adminId: "gm",
      participantUserIds: ["player", "enemy-owner"],
      state: {
        participants: {
          hero: { id: "hero", userId: "player", characterId: "hero-sheet" },
        },
      },
      status: "active",
      session: { participants: {} },
      version: 1,
      createdAt: "2026-11-26T00:00:00.000Z",
      updatedAt: "2026-11-26T00:00:00.000Z",
    };
  });
  it("requires authentication and forbids client-provided outcomes and rolls", async () => {
    expect((await post(null, { action: "approve", id: input.id })).status).toBe(
      401,
    );
    expect(
      (await post("gm", { action: "approve", id: input.id, rolls: [20, 1] }))
        .status,
    ).toBe(400);
    expect(
      (
        await post("player", {
          action: "propose",
          input: { ...input, result: "countered" },
        })
      ).status,
    ).toBe(400);
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("only accepts the sheet owner as proposer and the encounter GM as adjudicator", async () => {
    expect(
      (await post("enemy-owner", { action: "propose", input })).status,
    ).toBe(403);
    expect(
      (await post("player", { action: "approve", id: input.id })).status,
    ).toBe(403);
    expect(
      (await post("outsider", { action: "approve", id: input.id })).status,
    ).toBe(403);
    expect(mock.write).not.toHaveBeenCalled();
  });
  it.each([true, false])("authorizes exact announced Dano and resolves or continues once (counter wins: %s)", async (win) => {
    let state = createEncounterState("arena");
    let session = createSessionState();
    for (const [id, userId, characterId, initiative, x] of [
      ["enemy", "enemy-owner", "enemy-sheet", 20, 0],
      ["hero", "player", "hero-sheet", 10, 1],
    ] as const) {
      state = applyEncounterEvent(state, { type: "add-participant",
        participant: { id, userId, characterId, label: id, initiative, position: { x, y: 0 } },
      }).state;
      session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const power = (id: string): Power => ({
      id, name: id, rank: 5, descriptors: [id], modifiers: [],
      effects: [{ id: "dano", name: "Dano", action: "padrao", range: "distancia",
        baseCost: 1, category: "ataque", description: "", duration: "instantaneo" }],
    });
    mock.sheets.set("users/player/characters/hero-sheet", {
      ...resistanceCharacter(), id: "hero-sheet", userId: "player", powers: [power("water")],
    });
    mock.sheets.set("users/enemy-owner/characters/enemy-sheet", {
      ...resistanceCharacter(), id: "enemy-sheet", userId: "enemy-owner", powers: [power("fire")],
    });
    mock.data = { ...mock.data, state, session };
    const published = { id: "tag-attack-1", incoming: { ...input.source, effectId: "dano" }, subjectId: "hero" };
    const command = { action: "propose-interrupt", input: {
      id: "hero-interrupt", declarationId: published.id, method: "hero-point", counter: input.counter,
      incoming: published.incoming, subjectId: "hero",
    } };
    expect((await post("player", { action: "declare-damage", input: published })).status).toBe(403);
    expect((await post("player", command)).status).toBe(409);
    expect(mock.write).not.toHaveBeenCalled();
    expect((await post("enemy-owner", { action: "declare-damage", input: published })).status).toBe(200);
    expect((await post("enemy-owner", command)).status).toBe(403);
    expect((await post("player", { ...command, input: { ...command.input, subjectId: "enemy" } })).status).toBe(409);
    expect((await post("player", command)).status).toBe(200);
    expect(mock.write).toHaveBeenCalledTimes(2);
    expect((await post("player", command)).status).toBe(200);
    expect(mock.write).toHaveBeenCalledTimes(2);
    expect((await post("player", { action: "approve-interrupt", id: "hero-interrupt" })).status).toBe(403);
    const beforeDecision = await postDamage(new Request("https://midnight.invalid/api/encounters/arena/damage", {
      method: "POST",
      headers: { Authorization: "Bearer enemy-owner" },
      body: JSON.stringify({ powerId: "fire", effectId: "dano", targetId: "hero", counteringDeclarationId: published.id }),
    }), context);
    expect(beforeDecision.status).toBe(409);
    expect((await beforeDecision.json()).message).toMatch(/mestre ainda precisa/);
    expect((await post("enemy-owner", { action: "withdraw-damage", id: published.id })).status).toBe(409);
    expect(mock.write).toHaveBeenCalledTimes(2);
    const approved = await post("gm", { action: "approve-interrupt", id: "hero-interrupt" });
    expect(approved.status).toBe(200);
    expect((await approved.json()).record).toMatchObject({ status: "approved",
      authorizedTurn: "1:enemy", subjectId: "hero", approvedBy: "gm", declarationId: published.id,
    });
    expect((mock.data.session as typeof session).participants.hero.heroPoints).toBe(1);
    expect(mock.roll).not.toHaveBeenCalled();

    const execute = (body: unknown, token = "enemy-owner") => postDamage(new Request("https://midnight.invalid/api/encounters/arena/damage", {
      method: "POST", body: JSON.stringify(body), headers: { Authorization: `Bearer ${token}` },
    }), context);
    const attack = { powerId: "fire", effectId: "dano", targetId: "hero", counteringDeclarationId: published.id };
    const dice = vi.spyOn(Math, "random")
      .mockReturnValueOnce(win ? 0.99 : 0).mockReturnValueOnce(win ? 0 : 0.99).mockReturnValue(0);
    try {
      expect((await execute(attack, "player")).status).toBe(403);
      expect((await execute({ ...attack, powerId: "water" })).status).toBe(409);
      expect((await execute({ powerId: "fire", effectId: "dano", targetId: "hero" })).status).toBe(409);
      expect(dice).not.toHaveBeenCalled();
      const sourcePath = "users/enemy-owner/characters/enemy-sheet";
      const originalSource = mock.sheets.get(sourcePath)!;
      mock.sheets.set(sourcePath, {
        ...originalSource,
        powers: [{ ...originalSource.powers[0]!, descriptors: ["descritor alterado"] }],
      });
      const altered = await execute(attack);
      expect(altered.status).toBe(409);
      expect((await altered.json()).message).toMatch(/descritores mudaram/);
      expect(dice).not.toHaveBeenCalled();
      expect((mock.data.session as typeof session).participants.hero.heroPoints).toBe(1);
      mock.sheets.set(sourcePath, originalSource);
      const originalSession = mock.data.session as typeof session;
      const originalWrites = mock.write.mock.calls.length;
      for (const restriction of ["fighting", "dexterity"] as const) {
        mock.data.session = {
          ...originalSession,
          participants: {
            ...originalSession.participants,
            enemy: {
              ...originalSession.participants.enemy,
              ...(restriction === "fighting" ? { baseAbilityRanks: { LUT: -6 } } : { absentAbilities: ["DES"] }),
            },
          },
        };
        const originalPower = originalSource.powers[0]!;
        mock.sheets.set(sourcePath, { ...originalSource, powers: [{
          ...originalPower,
          effects: originalPower.effects.map((effect) => ({
            ...effect, range: restriction === "fighting" ? "perto" : "distancia",
          })),
        }] });
        const forbidden = await execute(attack);
        expect(forbidden.status).toBe(400);
        expect((await forbidden.json()).message).toMatch(
          restriction === "fighting" ? /debilitated Fighting/ : /absent Dexterity/,
        );
        expect(dice).not.toHaveBeenCalled();
        expect(mock.write).toHaveBeenCalledTimes(originalWrites);
        expect((mock.data.session as typeof session).participants.hero.heroPoints).toBe(1);
        expect((mock.data.session as typeof session).counteringInterrupts?.[0]?.status).toBe("approved");
        expect((mock.data.state as typeof state).actionsByParticipant.enemy.standard).toBe(1);
      }
      mock.data.session = originalSession;
      mock.sheets.set(sourcePath, originalSource);
      const response = await execute(attack);
      const outcome = await response.json();
      expect(response.status, outcome.message).toBe(200);
      if (win) expect(outcome.summary).toMatchObject({
        mode: "countered", receipt: { result: { outcome: "countered", firstD20: 20, secondD20: 1 } },
      });
      else expect(outcome.summary).toMatchObject({ outcome: "miss", attackTotal: expect.any(Number) });
      const committed = mock.data.session as typeof session;
      expect(committed.participants.hero.heroPoints).toBe(0);
      expect(committed.counteringInterrupts?.[0]?.result?.outcome).toBe(win ? "countered" : "failed");
      expect(committed.counteringDeclarations?.[0]?.status).toBe("resolved");
      expect((mock.data.state as typeof state).actionsByParticipant.enemy.standard).toBe(0);
      expect(dice).toHaveBeenCalledTimes(win ? 2 : 3);
      const before = mock.write.mock.calls.length;
      const replay = await execute(attack);
      expect(replay.status).toBe(200);
      expect((await replay.json()).summary).toEqual(outcome.summary);
      expect(mock.write).toHaveBeenCalledTimes(before);
      expect(dice).toHaveBeenCalledTimes(win ? 2 : 3);
    } finally {
      dice.mockRestore();
    }
  });

  it.each([false, true])("fences announced direct Damage through the delegated sheet (revoked: %s)", async (revoked) => {
    let state = createEncounterState("arena");
    let session = createSessionState();
    for (const [id, userId, characterId, initiative, x] of [
      ["enemy", "enemy-owner", "enemy-sheet", 20, 0],
      ["hero", "player", "hero-sheet", 10, 1],
    ] as const) {
      state = applyEncounterEvent(state, { type: "add-participant",
        participant: { id, userId, characterId, label: id, initiative, position: { x, y: 0 } },
      }).state;
      session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const power = (id: string): Power => ({
      id, name: id, rank: 5, descriptors: [id], modifiers: [],
      effects: [{ id: "dano", name: "Dano", action: "padrao", range: "distancia",
        baseCost: 1, category: "ataque", description: "", duration: "instantaneo" }],
    });
    mock.sheets.set("users/player/characters/hero-sheet", {
      ...resistanceCharacter(), id: "hero-sheet", userId: "player", powers: [power("water")],
    });
    mock.sheets.set("users/enemy-owner/characters/enemy-sheet", {
      ...resistanceCharacter(), id: "enemy-sheet", userId: "enemy-owner", powers: [power("fire")],
    });
    mock.data = { ...mock.data, tabletop: true, participantUserIds: ["player"], state, session };
    const announcement = {
      id: "delegated-attack-1", incoming: { ...input.source, effectId: "dano" }, subjectId: "hero",
    };
    const version = () => String(mock.data.version);
    const scoped = (body: unknown, uid = "gm", target = "countering") =>
      new Request("https://midnight.invalid/api/encounters/arena/" + target, {
        method: "POST",
        headers: { Authorization: "Bearer " + uid, "x-midnight-gm-turn-version": version() },
        body: JSON.stringify(body),
      });
    const declare = { action: "declare-damage", input: announcement };
    expect((await POST(scoped(declare, "player"), context)).status).toBe(403);
    const announced = await POST(scoped(declare), context);
    expect(announced.status).toBe(200);
    expect(await announced.json()).toMatchObject({ record: { ownerId: "enemy-owner", status: "announced" } });
    expect(mock.authority.size).toBe(1);
    const attack = { powerId: "fire", effectId: "dano", targetId: "hero", counteringDeclarationId: announcement.id };
    const execute = () => postDamage(scoped(attack, "gm", "damage"), context);
    if (revoked) {
      const key = "users/enemy-owner/characters/enemy-sheet";
      mock.sheets.set(key, { ...mock.sheets.get(key)!, adminHidden: true } as CharacterDocument);
    }
    const dice = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      const before = mock.write.mock.calls.length;
      const outcome = await execute();
      if (revoked) {
        expect(outcome.status).toBe(403);
        expect(mock.write).toHaveBeenCalledTimes(before);
        expect(dice).not.toHaveBeenCalled();
        const cancelled = await POST(scoped({ action: "withdraw-damage", id: announcement.id }), context);
        expect(cancelled.status).toBe(200);
        expect(await cancelled.json()).toMatchObject({ record: { status: "withdrawn" } });
        expect((mock.data.state as typeof state).actionsByParticipant.enemy.standard).toBe(1);
      } else {
        const answer = await outcome.json();
        expect(outcome.status, answer.message).toBe(200);
        expect((mock.data.session as typeof session).counteringDeclarations?.[0]?.status).toBe("resolved");
        expect((mock.data.state as typeof state).actionsByParticipant.enemy.standard).toBe(0);
      }
      expect(mock.authority.size).toBe(0);
      expect(mock.data.participantUserIds).toEqual(["player"]);
    } finally { dice.mockRestore(); }
  });

  it.each([false, true])("revalidates the delegated target before applying an approved interruption (revoked: %s)", async (revoked) => {
    let state = createEncounterState("arena");
    let session = createSessionState();
    for (const [id, userId, characterId, initiative, x] of [
      ["enemy", "enemy-owner", "enemy-sheet", 20, 0],
      ["hero", "player", "hero-sheet", 10, 1],
    ] as const) {
      state = applyEncounterEvent(state, { type: "add-participant",
        participant: { id, userId, characterId, label: id, initiative, position: { x, y: 0 } },
      }).state;
      session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const power = (id: string): Power => ({
      id, name: id, rank: 5, descriptors: [id], modifiers: [],
      effects: [{ id: "dano", name: "Dano", action: "padrao", range: "distancia",
        baseCost: 1, category: "ataque", description: "", duration: "instantaneo" }],
    });
    mock.sheets.set("users/player/characters/hero-sheet", {
      ...resistanceCharacter(), id: "hero-sheet", userId: "player", powers: [power("water")],
    });
    mock.sheets.set("users/enemy-owner/characters/enemy-sheet", {
      ...resistanceCharacter(), id: "enemy-sheet", userId: "enemy-owner", powers: [power("fire")],
    });
    mock.data = { ...mock.data, tabletop: true, participantUserIds: ["enemy-owner"], state, session };
    const announcement = { id: "gm-reaction-attack", incoming: { ...input.source, effectId: "dano" }, subjectId: "hero" };
    expect((await post("enemy-owner", { action: "declare-damage", input: announcement })).status).toBe(200);
    const proposal = { action: "propose-interrupt", input: {
      id: "gm-reaction-1", declarationId: announcement.id, method: "hero-point",
      counter: input.counter, incoming: announcement.incoming, subjectId: "hero",
    } };
    const gm = (url: string, body?: unknown) => new Request("https://midnight.invalid/api/encounters/arena/countering" + url, {
      method: body ? "POST" : "GET", headers: { Authorization: "Bearer gm",
        "x-midnight-gm-turn-version": String(mock.data.version) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const unavailable = await GET(gm("?reactingParticipantId=hero"), context);
    expect(unavailable.status).toBe(403);
    const options = await GET(gm("?reactingParticipantId=hero&declarationId=" + announcement.id), context);
    expect(options.status).toBe(200);
    expect(await options.json()).toMatchObject({ options: [{ powerId: "water" }] });
    const duplicateSubject = { ...proposal, input: { ...proposal.input, subjectId: "enemy" } };
    expect((await POST(gm("", duplicateSubject), context)).status).toBe(409);
    const response = await POST(gm("", proposal), context);
    expect(response.status).toBe(200);
    expect((await response.json()).record).toMatchObject({ counterOwnerId: "player", status: "pending" });
    expect(mock.authority.size).toBe(1);
    expect((await post("gm", { action: "approve-interrupt", id: proposal.input.id })).status).toBe(200);
    if (revoked) {
      const key = "users/player/characters/hero-sheet";
      mock.sheets.set(key, { ...mock.sheets.get(key)!, adminHidden: true } as CharacterDocument);
    }
    const dice = vi.spyOn(Math, "random").mockReturnValueOnce(revoked ? 0 : 0.99).mockReturnValue(0);
    try {
      const outcome = await postDamage(new Request("https://midnight.invalid/api/encounters/arena/damage", {
        method: "POST", headers: { Authorization: "Bearer enemy-owner" },
        body: JSON.stringify({ powerId: "fire", effectId: "dano", targetId: "hero", counteringDeclarationId: announcement.id }),
      }), context);
      const body = await outcome.json();
      expect(outcome.status, body.message).toBe(200);
      expect((mock.data.session as typeof session).counteringInterrupts?.[0]?.status).toBe(revoked ? "rejected" : "resolved");
      expect((mock.data.session as typeof session).participants.hero.heroPoints).toBe(revoked ? 1 : 0);
      expect(dice).toHaveBeenCalledTimes(revoked ? 1 : 2);
      expect(mock.authority.size).toBe(0);
    } finally { dice.mockRestore(); }
  });

  it("uses only the active array member at GET, proposal and approval, while retaining the incoming Affliction snapshot", async () => {
    let state = createEncounterState("arena");
    let session = createSessionState();
    for (const [id, userId, characterId, initiative] of [
      ["hero", "player", "hero-sheet", 20],
      ["enemy", "enemy-owner", "enemy-sheet", 10],
    ] as const) {
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: { id, userId, characterId, label: id, initiative },
      }).state;
      session = applySessionEvent(session, {
        type: "register-participant",
        participantId: id,
        kind: "character",
      }).state;
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const power = (id: string, effectId: string, rank: number): Power => ({
      id,
      name: id,
      rank,
      descriptors: [id],
      modifiers: [],
      effects: [
        {
          id: effectId,
          name: effectId,
          action: "padrao",
          range: "perto",
          baseCost: 1,
          category: "ataque",
          description: "",
          duration: "instantaneo",
        },
      ],
    });
    const appliedSource = power("fire", "aflicao", 7);
    state = applyEncounterEvent(state, {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [
        createAfflictionRecoverySchedule({
          power: appliedSource,
          actorId: "enemy",
          targetId: "hero",
          effectId: "aflicao",
          modifiers: [],
          difficulty: { label: "CD", value: 17, kind: "cd" },
        }),
      ],
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "encounter:arena:version:1:affliction:enemy:hero:degree-1",
        participantId: "hero",
        conditionId: "tonto",
        label: "Tonto",
        components: ["condition"],
        source: "power:fire:effect:aflicao",
      },
    }).state;
    const alternate = power("ice", "dano", 3);
    const sheet = {
      id: "hero-sheet",
      userId: "player",
      powers: [{ ...power("water", "dano", 5), alternatives: [alternate] }],
    } as CharacterDocument;
    mock.sheets.set("users/player/characters/hero-sheet", sheet);
    // The live source no longer has the old cast; only the persisted schedule
    // and the matched condition describe the already-applied Affliction.
    mock.sheets.set("users/enemy-owner/characters/enemy-sheet", {
      id: "enemy-sheet",
      userId: "enemy-owner",
      powers: [power("ash", "aflicao", 1)],
    } as CharacterDocument);
    mock.data = { ...mock.data, state, session };
    const list = () =>
      GET(
        new Request(
          "https://midnight.invalid/api/encounters/arena/countering",
          {
            headers: { Authorization: "Bearer player" },
          },
        ),
        context,
      );
    expect(await (await list()).json()).toMatchObject({
      counters: [{ powerId: "water", rank: 5 }],
      targets: [{ source: input.source, subjectId: "hero" }],
    });
    expect((await post("player", { action: "propose", input })).status).toBe(
      200,
    );

    const switched = selectStaticArray(state, session, sheet, {
      type: "select-static-array",
      participantId: "hero",
      arrayId: "water",
      memberId: "ice",
      expectedVersion: 2,
    });
    mock.data.state = switched;
    expect(await (await list()).json()).toMatchObject({
      counters: [{ powerId: "ice", rank: 3 }],
      targets: [{ source: input.source, subjectId: "hero" }],
    });
    mock.write.mockClear();
    expect(
      (
        await post("player", {
          action: "propose",
          input: { ...input, id: "inactive-request" },
        })
      ).status,
    ).toBe(409);
    expect((await post("gm", { action: "approve", id: input.id })).status).toBe(
      409,
    );
    expect(mock.write).not.toHaveBeenCalled();
    expect(mock.roll).not.toHaveBeenCalled();

    expect((await post("gm", { action: "reject", id: input.id })).status).toBe(
      200,
    );
    const active = {
      ...input,
      id: "active-request",
      counter: { ...input.counter, powerId: "ice" },
    };
    const proposed = await post("player", { action: "propose", input: active });
    expect(proposed.status).toBe(200);
    expect((await proposed.json()).record).toMatchObject({
      counterEffect: { rank: 3 },
      sourceEffect: { rank: 7, descriptors: ["fire"] },
    });
    mock.roll.mockReturnValueOnce(20).mockReturnValueOnce(1);
    const approved = await post("gm", { action: "approve", id: active.id });
    expect(approved.status).toBe(200);
    expect((await approved.json()).record.result).toMatchObject({
      outcome: "countered",
      firstTotal: 23,
      secondTotal: 8,
    });
  });
  it.each([false, true])("revalidates an active-sheet Countering proposal before ruling (access revoked: %s)", async (revoked) => {
    let state = createEncounterState("arena");
    let session = createSessionState();
    for (const [id, userId, characterId, initiative] of [
      ["hero", "player", "hero-sheet", 20],
      ["enemy", "enemy-owner", "enemy-sheet", 10],
    ] as const) {
      state = applyEncounterEvent(state, {
        type: "add-participant",
        participant: { id, userId, characterId, label: id, initiative },
      }).state;
      session = applySessionEvent(session, {
        type: "register-participant",
        participantId: id,
        kind: "character",
      }).state;
    }
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    const power = (id: string, effectId: string, rank: number): Power => ({
      id,
      name: id,
      rank,
      descriptors: [id],
      modifiers: [],
      effects: [
        {
          id: effectId,
          name: effectId,
          action: "padrao",
          range: "perto",
          baseCost: 1,
          category: "ataque",
          description: "",
          duration: "instantaneo",
        },
      ],
    });
    const appliedSource = power("fire", "aflicao", 7);
    state = applyEncounterEvent(state, {
      type: "enqueue-affliction-recovery-schedules",
      schedules: [
        createAfflictionRecoverySchedule({
          power: appliedSource,
          actorId: "enemy",
          targetId: "hero",
          effectId: "aflicao",
          modifiers: [],
          difficulty: { label: "CD", value: 17, kind: "cd" },
        }),
      ],
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "encounter:arena:version:1:affliction:enemy:hero:degree-1",
        participantId: "hero",
        conditionId: "tonto",
        label: "Tonto",
        components: ["condition"],
        source: "power:fire:effect:aflicao",
      },
    }).state;
    const alternate = power("ice", "dano", 3);
    const sheet = {
      id: "hero-sheet",
      userId: "player",
      powers: [{ ...power("water", "dano", 5), alternatives: [alternate] }],
    } as CharacterDocument;
    mock.sheets.set("users/player/characters/hero-sheet", sheet);
    // The live source no longer has the old cast; only the persisted schedule
    // and the matched condition describe the already-applied Affliction.
    mock.sheets.set("users/enemy-owner/characters/enemy-sheet", {
      id: "enemy-sheet",
      userId: "enemy-owner",
      powers: [power("ash", "aflicao", 1)],
    } as CharacterDocument);
    mock.data = { ...mock.data, tabletop: true, participantUserIds: ["enemy-owner"], state, session };
    const scoped = (token: string, version: number, body?: unknown) => new Request(
      "https://midnight.invalid/api/encounters/arena/countering",
      { method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + token,
          "x-midnight-gm-turn-version": String(version) }, ...(body ? { body: JSON.stringify(body) } : {}) },
    );
    expect((await GET(scoped("gm", 2), context)).status).toBe(409);
    expect((await GET(scoped("enemy-owner", 1), context)).status).toBe(403);
    const key = "users/enemy-owner/characters/enemy-sheet";
    const enemy = mock.sheets.get(key)!;
    mock.sheets.set(key, { ...enemy, adminHidden: true } as CharacterDocument);
    expect(await (await GET(scoped("gm", 1), context)).json()).toMatchObject({ targets: [] });
    expect((await POST(scoped("gm", 1, { action: "propose", input }), context)).status).toBe(403);
    mock.sheets.set(key, enemy);
    expect(await (await GET(scoped("gm", 1), context)).json()).toMatchObject({
      actorId: "hero", counters: [{ powerId: "water" }], targets: [{ subjectId: "hero" }],
    });
    const response = await POST(scoped("gm", 1, { action: "propose", input }), context);
    expect(response.status).toBe(200);
    expect(mock.authority.size).toBe(1);
    expect((await response.json()).record).toMatchObject({ submittedBy: "gm", status: "pending" });
    if (revoked) mock.sheets.set("users/player/characters/hero-sheet", { ...sheet, adminHidden: true } as CharacterDocument);
    if (!revoked) mock.roll.mockReturnValueOnce(20).mockReturnValueOnce(1);
    const outcome = await post("gm", { action: "approve", id: input.id });
    expect(outcome.status).toBe(200);
    expect((await outcome.json()).record.status).toBe(revoked ? "rejected" : "resolved");
    expect(mock.roll).toHaveBeenCalledTimes(revoked ? 0 : 2);
    expect(mock.authority.size).toBe(0);
    expect(mock.data.participantUserIds).toEqual(["enemy-owner"]);
  });
  it("returns the persisted outcome when an already resolved decision is retried", async () => {
    const persisted = {
      ...input,
      submittedBy: "player",
      status: "resolved",
      result: {
        outcome: "countered",
        firstD20: 20,
        secondD20: 9,
        firstTotal: 25,
        secondTotal: 14,
      },
    };
    mock.data.session = { participants: {}, counteringRecords: [persisted] };
    const response = await post("gm", { action: "approve", id: input.id });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ record: persisted });
    const repeatedProposal = await post("player", { action: "propose", input });
    expect(repeatedProposal.status).toBe(200);
    expect(await repeatedProposal.json()).toEqual({ record: persisted });
    expect(mock.write).not.toHaveBeenCalled();
  });
  it("keeps pending and decided requests across natural recovery, persisted events, regeneration and replay", async () => {
    let state = createEncounterState("arena");
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: "hero",
        userId: "player",
        characterId: "hero-sheet",
        label: "Hero",
        initiative: 20,
      },
    }).state;
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: "enemy",
        userId: "enemy-owner",
        characterId: "enemy-sheet",
        label: "Enemy",
        initiative: 10,
      },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;
    let session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
      regeneration: {
        powerId: "regen",
        effectId: "regeneracao",
        rank: 10,
        source: "sunlight",
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: "enemy",
      kind: "character",
    }).state;
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "old-damage-penalty",
        participantId: "hero",
        label: "Damage resistance penalty",
        value: -1,
        appliesTo: ["salvamento"],
        source: "damage-resistance",
      },
    }).state;

    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "enemy-damage-penalty",
        participantId: "enemy",
        label: "Damage resistance penalty",
        value: -1,
        appliesTo: ["salvamento"],
        source: "damage-resistance",
      },
    }).state;

    const request = {
      ...input,
      submittedBy: "player",
      turnKey: JSON.stringify([state.round, state.activeParticipantId]),
      counterEffect: {
        label: "Water",
        rank: 5,
        descriptors: ["water"],
        action: "standard",
        range: "distancia",
      },
      sourceEffect: {
        label: "Fire",
        rank: 5,
        descriptors: ["fire"],
        action: "standard",
        range: "distancia",
      },
      conditionIds: ["previous-condition"],
    };
    const resolved = {
      ...request,
      status: "resolved",
      result: {
        outcome: "countered",
        firstD20: 20,
        secondD20: 9,
        firstTotal: 25,
        secondTotal: 14,
      },
    };
    const pending = { ...request, id: "pending-2", status: "pending" };
    const rejected = { ...request, id: "rejected-3", status: "rejected" };
    mock.data = {
      ...mock.data,
      state,
      session: { ...session, counteringRecords: [resolved, pending, rejected] },
    };

    const recover = () =>
      recoverDamage(
        new Request(
          "https://midnight.invalid/api/encounters/arena/recover-damage",
          {
            method: "POST",
            headers: { Authorization: "Bearer gm" },
            body: JSON.stringify({
              targetId: "enemy",
              idempotencyKey: "natural-countering-regression",
            }),
          },
        ),
        context,
      );
    const healed = await recover();
    expect(healed.status).toBe(200);
    expect((await healed.json()).encounter.session).toMatchObject({
      participants: { enemy: { temporaryModifiers: [] } },
      counteringRecords: [resolved, pending, rejected],
    });
    mock.write.mockClear();
    expect((await recover()).status).toBe(200);
    expect(mock.write).not.toHaveBeenCalled();

    const event = (entry: unknown) =>
      postEvent(
        new Request("https://midnight.invalid/api/encounters/arena/events", {
          method: "POST",
          headers: { Authorization: "Bearer gm" },
          body: JSON.stringify({ event: entry }),
        }),
        context,
      );
    const availability = await event({
      type: "set-regeneration-source",
      participantId: "hero",
      available: true,
    });
    expect(availability.status).toBe(200);
    expect(
      (await availability.json()).encounter.session.counteringRecords,
    ).toEqual([resolved, pending, rejected]);

    const advanced = await event({ type: "advance-turn" });
    expect(advanced.status).toBe(200);
    const reopened = (await advanced.json()).encounter;
    expect(reopened.state.activeParticipantId).toBe("enemy");
    expect(reopened.session.participants.hero.temporaryModifiers).toHaveLength(
      1,
    );
    const wrapped = await event({ type: "advance-turn" });
    expect(wrapped.status).toBe(200);
    const nextRound = (await wrapped.json()).encounter;
    expect(nextRound.state.round).toBe(2);
    expect(nextRound.session.participants.hero.temporaryModifiers).toHaveLength(
      0,
    );
    expect(nextRound.session.counteringRecords).toEqual([
      resolved,
      pending,
      rejected,
    ]);
    expect(reopened.session.counteringRecords).toEqual([
      resolved,
      pending,
      rejected,
    ]);

    mock.write.mockClear();
    const responses = await Promise.all([
      post("gm", { action: "approve", id: resolved.id }),
      post("gm", { action: "reject", id: rejected.id }),
      post("player", { action: "propose", input }),
    ]);
    for (const response of responses) expect(response.status).toBe(200);
    expect(
      await Promise.all(responses.map((response) => response.json())),
    ).toEqual([
      { record: resolved },
      { record: rejected },
      { record: resolved },
    ]);
    expect(mock.roll).not.toHaveBeenCalled();
    expect(mock.write).not.toHaveBeenCalled();
  });
});
