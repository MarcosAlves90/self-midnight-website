import { describe, expect, it } from "vitest";
import { inspectImportedBuilds } from "./import-build-report";
import { exportCharacterPack } from "./export";
import { migrateCharacterPack } from "./migrations";
import { parseCharacterPack } from "./parse";
import { serializeCharacterPack } from "./serialize";
import type { CharacterDocument } from "@/lib/types/character";
import type { CharacterPack } from "./types";
import { toCharacterImportPlan } from "./validate";

const baseCharacter = {
  identity: {
    name: "Diana Prince",
    heroName: "Mulher-Maravilha",
    alternateIdentity: "",
    gender: "",
    age: "",
    height: "",
    weight: "",
    eyes: "",
    hair: "",
    groupAffiliation: "",
    baseOfOperations: "",
    powerOrigin: "",
    motivation: "",
    placeOfBirth: "",
    occupation: "",
    favoriteColor: "",
    history: "",
    complications: [],
  },
  attributes: { FOR: 4 },
  skills: [{ id: "ATLETISMO", value: 2, others: 0 }],
  powers: [],
  status: { powerLevel: 10, extraPoints: 0 },
  defenses: { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
  customDescriptors: [],
};

const v2Pack: CharacterPack = {
  format: "midnight.character-pack",
  version: 2,
  meta: { title: "Pacote v2" },
  folders: [],
  characters: [
    {
      ...baseCharacter,
      advantages: [
        {
          id: "advantage-1",
          advantageId: "ataque_corpo_a_corpo",
          ranks: 2,
          notes: "Usar com ataques corpo a corpo.",
        },
      ],
    },
  ],
};

describe("character pack advantages and v2 migration", () => {
  it.each([
    { ranks: 7, additionalLanguages: undefined, issue: "incomplete" },
    { ranks: 2, additionalLanguages: ["Português"], issue: "incomplete" },
    { ranks: 2, additionalLanguages: ["Português", "  Portugue\u0302s  "], issue: "duplicate" },
    { ranks: 1, additionalLanguages: ["Francês", "Klingon"], issue: "excess" },
    { ranks: 3, additionalLanguages: ["Libras", "Klingon", "Francês", "Osiriano"], issue: undefined },
  ])("reports language choices without changing imported data: $issue", ({ ranks, additionalLanguages, issue }) => {
    const advantage = {
      id: "additional-languages",
      advantageId: "linguista",
      ranks,
      notes: "Idiomas antigos anotados livremente.",
      ...(additionalLanguages ? { additionalLanguages } : {}),
    };
    const pack: CharacterPack = {
      ...v2Pack,
      characters: [{ ...v2Pack.characters[0], advantages: [advantage] }],
    };
    const source = serializeCharacterPack(pack);
    const result = parseCharacterPack(source);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected languages pack to parse");
    expect(result.pack.characters[0].advantages).toEqual([advantage]);
    const { plan } = result;
    const notices = inspectImportedBuilds(plan, result.pack).filter(({ code }) =>
      code.startsWith("advantage.languages-")
    );
    expect(plan.characters[0].data.advantages).toEqual([advantage]);
    expect(serializeCharacterPack(pack)).toEqual(source);
    if (ranks === 7) expect(notices).toContainEqual(expect.objectContaining({ limit: 64, actual: 0 }));
    if (issue) {
      expect(notices).toContainEqual(expect.objectContaining({
        code: `advantage.languages-${issue}`,
        path: "characters[0].advantages[0].additionalLanguages",
      }));
    } else {
      expect(notices).toEqual([]);
    }
  });

  it("rejects structurally malformed additional-language data", () => {
    const badPack = {
      ...v2Pack,
      characters: [{ ...v2Pack.characters[0], advantages: [{
        id: "linguist", advantageId: "linguista", ranks: 2,
        additionalLanguages: ["", 4],
      }] }],
    };
    expect(parseCharacterPack(JSON.stringify(badPack))).toMatchObject({ ok: false });
  });

  it("round-trips configured Skill Mastery skill IDs", () => {
    const advantages = [
      {
        id: "mastery",
        advantageId: "maestria_em_pericia",
        ranks: 2,
        masteredSkillIds: ["ATLETISMO", null],
      },
    ];
    const pack = {
      ...v2Pack,
      characters: [{ ...v2Pack.characters[0], advantages }],
    };
    const result = parseCharacterPack(serializeCharacterPack(pack));

    expect(result).toMatchObject({ ok: true });
    if (!result.ok)
      throw new Error("expected configured mastery pack to parse");
    expect(result.pack.characters[0].advantages).toEqual(advantages);
  });

  it("allows a mastered zero-rank base skill to survive pack export and import", () => {
    const advantages = [
      {
        id: "mastery",
        advantageId: "maestria_em_pericia",
        ranks: 1,
        masteredSkillIds: ["ATLETISMO"],
      },
    ];
    const sourcePack: CharacterPack = {
      ...v2Pack,
      characters: [
        {
          ...v2Pack.characters[0],
          skills: [],
          advantages,
        },
      ],
    };
    const importedData = toCharacterImportPlan(sourcePack).characters[0].data;
    const character: CharacterDocument = {
      ...importedData,
      id: "zero-rank-mastery",
      userId: "user-1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      version: 1,
    };

    const exported = exportCharacterPack({
      characters: [character],
      folders: [],
    });
    const result = parseCharacterPack(serializeCharacterPack(exported));

    expect(
      exported.characters[0].skills.map((skill) => skill.id),
    ).not.toContain("ATLETISMO");
    expect(result).toMatchObject({ ok: true });
    if (!result.ok)
      throw new Error("expected zero-rank mastery export to parse");
    expect(result.plan.characters[0].data.advantages).toEqual(advantages);
  });

  it("rejects duplicate skills assigned to Skill Mastery ranks", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              {
                id: "mastery",
                advantageId: "maestria_em_pericia",
                ranks: 2,
                masteredSkillIds: ["ATLETISMO", "ATLETISMO"],
              },
            ],
          },
        ],
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].advantages[0].masteredSkillIds",
          message: expect.stringContaining("únicas"),
        }),
      ]),
    });
  });

  it("rejects a Skill Mastery ID absent from the character skills", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              {
                id: "mastery",
                advantageId: "maestria_em_pericia",
                ranks: 1,
                masteredSkillIds: ["NAO_EXISTE"],
              },
            ],
          },
        ],
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].advantages[0].masteredSkillIds",
        }),
      ]),
    });
  });

  it("rejects a template skill assigned to Skill Mastery", () => {
    const result = parseCharacterPack(
      serializeCharacterPack({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            skills: [
              ...v2Pack.characters[0].skills,
              { id: "ESPECIALIDADE", value: 0, others: 0 },
            ],
            advantages: [
              {
                id: "mastery",
                advantageId: "maestria_em_pericia",
                ranks: 1,
                masteredSkillIds: ["ESPECIALIDADE"],
              },
            ],
          },
        ],
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].advantages[0].masteredSkillIds",
        }),
      ]),
    });
  });

  it("migrates v1 packs to canonical v2 by adding empty advantages without dropping unknown fields", () => {
    const v1Pack = {
      ...v2Pack,
      version: 1,
      packUnknown: { preserved: true },
      extensions: { "midnight.future": { enabled: true } },
      characters: [
        {
          ...baseCharacter,
          legacyUnknown: "kept",
        },
      ],
    };

    const migrated = migrateCharacterPack(v1Pack);

    expect(migrated).toMatchObject({
      version: 2,
      packUnknown: { preserved: true },
      extensions: { "midnight.future": { enabled: true } },
      characters: [
        {
          advantages: [],
          legacyUnknown: "kept",
        },
      ],
    });
  });

  it("keeps v2 migration idempotent", () => {
    expect(migrateCharacterPack(v2Pack)).toEqual(v2Pack);
  });

  it("parses known advantages into the import plan without changing instance or definition IDs", () => {
    const result = parseCharacterPack(serializeCharacterPack(v2Pack));

    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw new Error("expected v2 pack to parse");
    expect(result.pack.characters[0].advantages).toEqual(
      v2Pack.characters[0].advantages,
    );
    expect(result.plan.characters[0].data.advantages).toEqual(
      v2Pack.characters[0].advantages,
    );
  });

  it("parses the official Sidekick advantage without creating a runtime entity", () => {
    const result = parseCharacterPack(
      serializeCharacterPack({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              { id: "sidekick-1", advantageId: "sidekick", ranks: 2 },
            ],
          },
        ],
      }),
    );

    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw new Error("expected Sidekick pack to parse");
    expect(result.plan.characters[0].data.advantages).toEqual([
      { id: "sidekick-1", advantageId: "sidekick", ranks: 2 },
    ]);
  });

  it("rejects unknown official advantages unless they are explicitly namespaced extensions", () => {
    const officialUnknown = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              { id: "unknown", advantageId: "inexistente", ranks: 1 },
            ],
          },
        ],
      }),
    );
    const namedExtension = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              {
                id: "custom-1",
                advantageId: "campanha:contato_real",
                ranks: 1,
                extension: "campanha",
                notes: "Vantagem caseira nomeada pela mesa.",
              },
            ],
          },
        ],
      }),
    );
    const mismatchedExtension = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              {
                id: "bad",
                advantageId: "inexistente",
                ranks: 1,
                extension: "campanha",
              },
            ],
          },
        ],
      }),
    );

    expect(officialUnknown).toEqual({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].advantages[0].advantageId",
          message: expect.stringContaining("desconhecida"),
        }),
      ]),
    });
    expect(namedExtension).toMatchObject({ ok: true });
    expect(mismatchedExtension).toMatchObject({ ok: false });
    if (!namedExtension.ok)
      throw new Error("expected named extension advantage to parse");
    expect(namedExtension.pack.characters[0].advantages?.[0]).toMatchObject({
      advantageId: "campanha:contato_real",
      extension: "campanha",
      notes: "Vantagem caseira nomeada pela mesa.",
    });
  });

  it("validates ranks against ranked and maxRanks metadata from the official catalog", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              { id: "unranked", advantageId: "ataque_acurado", ranks: 2 },
              { id: "too-many", advantageId: "ataque_preciso", ranks: 5 },
            ],
          },
        ],
      }),
    );

    expect(result).toEqual({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ path: "characters[0].advantages[0].ranks" }),
        expect.objectContaining({ path: "characters[0].advantages[1].ranks" }),
      ]),
    });
  });

  it("rejects duplicate advantageId entries even when instance ids differ", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...v2Pack,
        characters: [
          {
            ...v2Pack.characters[0],
            advantages: [
              { id: "first", advantageId: "ataque_corpo_a_corpo", ranks: 1 },
              { id: "second", advantageId: "ataque_corpo_a_corpo", ranks: 2 },
            ],
          },
        ],
      }),
    );

    expect(result).toEqual({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].advantages[1].advantageId",
          message: expect.stringContaining("único"),
        }),
      ]),
    });
  });

  it("round-trips exported advantages and a mastered specialization", () => {
    const exported = exportCharacterPack({
      folders: [],
      characters: [
        {
          id: "character-1",
          userId: "user-1",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
          version: 1,
          identity: {
            ...baseCharacter.identity,
            complications: [],
          },
          attributes: [
            {
              id: "forca",
              name: "Força",
              abbreviation: "FOR",
              color: "red",
              value: 4,
              type: "attribute",
            },
          ],
          skills: [
            {
              id: "ESPECIALIDADE-CIENCIA",
              name: "Especialidade: Ciência",
              attribute: "INT",
              value: 2,
              others: 0,
              parentId: "ESPECIALIDADE",
              specialization: "Ciência",
            },
          ],
          powers: [],
          advantages: [
            {
              id: "advantage-1",
              advantageId: "ataque_corpo_a_corpo",
              ranks: 2,
            },
            {
              id: "advantage-2",
              advantageId: "sorte",
              ranks: 1,
              notes: "Reservar para rerrolagens.",
            },
            {
              id: "mastery-1",
              advantageId: "maestria_em_pericia",
              ranks: 1,
              masteredSkillIds: ["ESPECIALIDADE-CIENCIA"],
            },
          ],
          status: { powerLevel: 10, extraPoints: 0 },
          defenses: baseCharacter.defenses,
          customDescriptors: [],
        },
      ],
    });

    const result = parseCharacterPack(serializeCharacterPack(exported));

    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw new Error("expected exported v2 pack to parse");
    expect(result.pack.characters[0].advantages).toHaveLength(3);
    expect(result.plan.characters[0].data.advantages).toEqual(
      exported.characters[0].advantages,
    );
    expect(result.pack.characters[0].skills).toContainEqual({
      id: "ESPECIALIDADE-CIENCIA",
      value: 2,
      others: 0,
      parentId: "ESPECIALIDADE",
      specialization: "Ciência",
    });
    expect(result.plan.characters[0].data.skills).toContainEqual(
      expect.objectContaining({
        id: "ESPECIALIDADE-CIENCIA",
        parentId: "ESPECIALIDADE",
        specialization: "Ciência",
      }),
    );
  });
});

describe("portable combat advantage choices", () => {
  it("preserves typed Precise Attack selections and rejects repeats or excess", () => {
    const valid = {
      id: "precise", advantageId: "ataque_preciso", ranks: 2,
      preciseAttackFocuses: ["close-cover", "ranged-concealment"] as const,
    };
    const character = v2Pack.characters[0];
    const build = { ...v2Pack, characters: [
      { ...character, advantages: [{ ...valid, preciseAttackFocuses: [...valid.preciseAttackFocuses] }] },
    ] };
    const read = parseCharacterPack(serializeCharacterPack(build));
    expect(read.ok).toBe(true);
    if (read.ok) expect(read.plan.characters[0].data.advantages).toEqual([
      { ...valid, preciseAttackFocuses: [...valid.preciseAttackFocuses] },
    ]);
    for (const invalid of [
      ["close-cover", "close-cover"], ["close-cover", "ranged-cover", "ranged-concealment"],
    ]) {
      const corrupt = { ...build, characters: [{ ...build.characters[0],
        advantages: [{ ...valid, preciseAttackFocuses: invalid }],
      }] };
      expect(parseCharacterPack(JSON.stringify(corrupt)).ok).toBe(false);
    }
  });

  it("rejects an improved critical selection pointing to a missing attack", () => {
    const build = { ...v2Pack, characters: [{ ...v2Pack.characters[0],
      advantages: [{
        id: "critical", advantageId: "critico_aprimorado", ranks: 1,
        improvedCriticalAttack: { powerId: "deleted", effectId: "dano" },
      }],
    }] };
    expect(parseCharacterPack(JSON.stringify(build)).ok).toBe(false);
  });
});
