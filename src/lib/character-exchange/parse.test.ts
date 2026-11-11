import { describe, expect, it } from "vitest";
import { formatCharacterPackErrors, parseCharacterPack } from "./parse";
import { serializeCharacterPack } from "./serialize";
import type { CharacterPack } from "./types";

const validPack: CharacterPack = {
  format: "midnight.character-pack",
  version: 2,
  folders: [{ key: "vigilantes", name: "Vigilantes", parentKey: null }],
  characters: [
    {
      folderKey: "vigilantes",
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
      advantages: [],
      status: { powerLevel: 10, extraPoints: 0 },
      defenses: {
        aparar: 0,
        esquiva: 0,
        fortitude: 0,
        resistencia: 0,
        vontade: 0,
      },
      customDescriptors: [],
    },
  ],
};

const validPower = {
  id: "power-1",
  name: "Laço",
  rank: 1,
  descriptors: [],
  effects: [
    {
      id: "effect-1",
      name: "Afligir",
      baseCost: 1,
      description: "",
      category: "controle" as const,
      action: "padrao" as const,
      range: "perto" as const,
      duration: "instantaneo" as const,
    },
  ],
  modifiers: [],
};

const targetedModifier = {
  id: "modifier-instance-1",
  modifierId: "modifier-1",
  appliesTo: ["effect-1"],
  modifier: {
    id: "modifier-1",
    name: "Alcance",
    type: "extra" as const,
    costPerRank: 1,
    description: "",
    appliesTo: ["catalog-effect-id"],
  },
};

describe("character pack parsing", () => {
  it("accepts raw JSON and one fenced JSON block", () => {
    const source = serializeCharacterPack(validPack);

    expect(parseCharacterPack(source)).toMatchObject({ ok: true });
    expect(parseCharacterPack(`\`\`\`json\n${source}\`\`\``)).toMatchObject({
      ok: true,
    });
  });

  it("accepts negative attribute values (down to -5)", () => {
    const packWithNegativeAttr = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          attributes: {
            FOR: -2,
            VIG: -5,
            AGI: 0,
            DES: 1,
            LUT: 2,
            INT: -1,
            PRO: 3,
            PRE: -3,
          },
        },
      ],
    };
    const result = parseCharacterPack(
      serializeCharacterPack(packWithNegativeAttr),
    );
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.plan.characters[0].data.attributes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "FOR", value: -2 }),
          expect.objectContaining({ id: "VIG", value: -5 }),
          expect.objectContaining({ id: "PRE", value: -3 }),
        ]),
      );
    }
  });

  describe("OUTSIDE_OFFICIAL_LIMITS", () => {
    it("accepts attribute values outside the official -5..20 range and round-trips them", () => {
      const pack = {
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: {
              FOR: -50,
              VIG: 21,
              AGI: 0,
              DES: 1,
              LUT: 2,
              INT: -1,
              PRO: 3,
              PRE: -3,
            },
          },
        ],
      };
      const result = parseCharacterPack(serializeCharacterPack(pack));
      expect(result).toMatchObject({ ok: true });
      if (result.ok) {
        expect(result.plan.characters[0].data.attributes).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: "FOR", value: -50 }),
            expect.objectContaining({ id: "VIG", value: 21 }),
          ]),
        );
        const reparsed = parseCharacterPack(
          serializeCharacterPack(result.pack),
        );
        expect(reparsed).toMatchObject({ ok: true });
      }
    });

    it("accepts skill values outside -9999..9999 and round-trips them", () => {
      const pack = {
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            skills: [
              { id: "ATLETISMO", value: -10000, others: 0 },
              { id: "PERCEPCAO", value: 10000, others: -10000 },
              { id: "FURTIVIDADE", value: 0, others: -10000 },
            ],
          },
        ],
      };
      const result = parseCharacterPack(serializeCharacterPack(pack));
      expect(result).toMatchObject({ ok: true });
      if (result.ok) {
        expect(result.plan.characters[0].data.skills).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: "ATLETISMO", value: -10000 }),
            expect.objectContaining({
              id: "PERCEPCAO",
              value: 10000,
              others: -10000,
            }),
            expect.objectContaining({
              id: "FURTIVIDADE",
              value: 0,
              others: -10000,
            }),
          ]),
        );
        const reparsed = parseCharacterPack(
          serializeCharacterPack(result.pack),
        );
        expect(reparsed).toMatchObject({ ok: true });
      }
    });

    it("rejects non-numeric and non-finite attribute and skill values", () => {
      const nonNumericAttr = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: { ...validPack.characters[0].attributes, FOR: "abc" },
          },
        ],
      });
      expect(parseCharacterPack(nonNumericAttr).ok).toBe(false);

      const nonFiniteAttr = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: { ...validPack.characters[0].attributes, FOR: NaN },
          },
        ],
      });
      expect(parseCharacterPack(nonFiniteAttr).ok).toBe(false);

      const nonNumericSkill = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            skills: [{ id: "ATLETISMO", value: "x", others: 0 }],
          },
        ],
      });
      expect(parseCharacterPack(nonNumericSkill).ok).toBe(false);

      const nonFiniteSkill = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            skills: [{ id: "ATLETISMO", value: 2, others: Infinity }],
          },
        ],
      });
      expect(parseCharacterPack(nonFiniteSkill).ok).toBe(false);
    });

    it("rejects attribute rank and skill value above Number.MAX_SAFE_INTEGER", () => {
      const tooBigAttr = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: {
              ...validPack.characters[0].attributes,
              FOR: Number.MAX_SAFE_INTEGER + 1,
            },
          },
        ],
      });
      expect(parseCharacterPack(tooBigAttr).ok).toBe(false);

      const tooBigSkill = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            skills: [
              {
                id: "ATLETISMO",
                value: Number.MAX_SAFE_INTEGER + 1,
                others: 0,
              },
            ],
          },
        ],
      });
      expect(parseCharacterPack(tooBigSkill).ok).toBe(false);
    });
  });

  describe("PRECISION_OVERFLOW", () => {
    it("rejects pack where MAX_SAFE_INTEGER attribute + skill value 2 would cause combined overflow", () => {
      // FOR = MAX_SAFE_INTEGER passes isValidAbilityRank (Number.isSafeInteger).
      // Skill value = 2 passes skill validation (abs(2) <= MAX_SAFE_INTEGER).
      // But downstream (attribute base + skill rank, PP * 2) would exceed safe integer bounds.
      const overflowPack = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: { FOR: Number.MAX_SAFE_INTEGER },
            skills: [{ id: "ATLETISMO", value: 2, others: 0 }],
          },
        ],
      });
      const result = parseCharacterPack(overflowPack);
      expect(result.ok).toBe(false);
      if (result.ok)
        throw new Error("expected precision overflow to be rejected");
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          message: expect.stringMatching(/overflow|precis/i),
        }),
      );
    });

    it("accepts valid safe fraction 0.5 for skill values/others", () => {
      const pack = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: { ...validPack.characters[0].attributes, FOR: -50 },
            skills: [{ id: "ATLETISMO", value: 0.5, others: 0.5 }],
          },
        ],
      });
      expect(parseCharacterPack(pack)).toMatchObject({ ok: true });
    });

    it("accepts -50 attribute value (outside official limits, no precision risk)", () => {
      const pack = JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            attributes: { FOR: -50 },
          },
        ],
      });
      expect(parseCharacterPack(pack)).toMatchObject({ ok: true });
    });
  });

  it("accepts negative skill others (penalties)", () => {
    const packWithPenalty = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          skills: [
            { id: "FURTIVIDADE", value: 1, others: -5 },
            { id: "PERCEPCAO", value: 0, others: -2 },
          ],
        },
      ],
    };
    const result = parseCharacterPack(serializeCharacterPack(packWithPenalty));
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.plan.characters[0].data.skills).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "FURTIVIDADE", value: 1, others: -5 }),
          expect.objectContaining({ id: "PERCEPCAO", value: 0, others: -2 }),
        ]),
      );
    }
  });

  it("accepts skill others at -10000 and 10000 boundaries", () => {
    const pack = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          skills: [
            { id: "ATLETISMO", value: 2, others: -10000 },
            { id: "PERCEPCAO", value: 0, others: 10000 },
          ],
        },
      ],
    };
    const result = parseCharacterPack(serializeCharacterPack(pack));
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.plan.characters[0].data.skills).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: "ATLETISMO",
            value: 2,
            others: -10000,
          }),
          expect.objectContaining({ id: "PERCEPCAO", value: 0, others: 10000 }),
        ]),
      );
    }
  });

  it("accepts negative skill ranks as a house rule (NEGATIVE_SKILL_HOUSE_RULE)", () => {
    const packNegRank = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          skills: [
            { id: "ATLETISMO", value: -1, others: 0 },
            { id: "PERCEPCAO", value: -5, others: -2 },
            { id: "FURTIVIDADE", value: -9999, others: 0 },
            { id: "INTIMIDACAO", value: 0, others: 0 },
            { id: "ENGANACAO", value: 3, others: 1 },
          ],
        },
      ],
    };
    const result = parseCharacterPack(serializeCharacterPack(packNegRank));
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.plan.characters[0].data.skills).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "ATLETISMO", value: -1 }),
          expect.objectContaining({ id: "PERCEPCAO", value: -5, others: -2 }),
          expect.objectContaining({ id: "FURTIVIDADE", value: -9999 }),
          expect.objectContaining({ id: "INTIMIDACAO", value: 0 }),
          expect.objectContaining({ id: "ENGANACAO", value: 3, others: 1 }),
        ]),
      );
    }
  });

  it("accepts skill values outside -9999..9999 and round-trips them", () => {
    const pack = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          skills: [
            { id: "ATLETISMO", value: -10000, others: 0 },
            { id: "PERCEPCAO", value: 10000, others: -10000 },
            { id: "FURTIVIDADE", value: 0, others: -10000 },
          ],
        },
      ],
    };
    const result = parseCharacterPack(serializeCharacterPack(pack));
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.plan.characters[0].data.skills).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: "ATLETISMO", value: -10000 }),
          expect.objectContaining({
            id: "PERCEPCAO",
            value: 10000,
            others: -10000,
          }),
          expect.objectContaining({
            id: "FURTIVIDADE",
            value: 0,
            others: -10000,
          }),
        ]),
      );
      const reparsed = parseCharacterPack(serializeCharacterPack(result.pack));
      expect(reparsed).toMatchObject({ ok: true });
    }
  });

  it("rejects non-numeric and non-finite skill values", () => {
    const nonNumeric = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          skills: [{ id: "ATLETISMO", value: "x", others: 0 }],
        },
      ],
    };
    expect(parseCharacterPack(JSON.stringify(nonNumeric)).ok).toBe(false);

    const nonFinite = {
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          skills: [{ id: "ATLETISMO", value: 2, others: Infinity }],
        },
      ],
    };
    expect(parseCharacterPack(JSON.stringify(nonFinite)).ok).toBe(false);
  });

  it("normalizes a UTF-8 BOM and rejects text surrounding a fenced block", () => {
    const source = serializeCharacterPack(validPack);

    expect(parseCharacterPack(`\uFEFF  ${source}  `)).toMatchObject({
      ok: true,
    });
    expect(
      parseCharacterPack(`Aqui esta:\n\`\`\`json\n${source}\`\`\``),
    ).toMatchObject({
      ok: false,
    });
  });

  it("accepts raw JSON when an identity string contains backticks", () => {
    const source = JSON.stringify({
      ...validPack,
      characters: [
        {
          ...validPack.characters[0],
          identity: {
            ...validPack.characters[0].identity,
            history: "Use ```blocos``` na história.",
          },
        },
      ],
    });

    expect(parseCharacterPack(source)).toMatchObject({ ok: true });
  });

  it("rejects malformed JSON", () => {
    expect(parseCharacterPack('{"format":')).toMatchObject({
      ok: false,
      errors: [{ path: "$", message: expect.any(String) }],
    });
  });

  it("reports precise paths and rejects the complete batch", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            identity: { ...validPack.characters[0].identity, heroName: "" },
          },
        ],
      }),
    );

    expect(result).toEqual({
      ok: false,
      errors: [
        {
          path: "characters[0].identity.heroName",
          message: expect.any(String),
        },
      ],
    });
  });

  it("rejects future versions without attempting migration", () => {
    const result = parseCharacterPack(
      JSON.stringify({ ...validPack, version: 99 }),
    );

    expect(result.ok).toBe(false);
    if (result.ok)
      throw new Error("expected the future version to be rejected");
    expect(formatCharacterPackErrors(result.errors)).toContain("versão");
  });

  it("rejects unknown references and folder cycles", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        folders: [
          { key: "one", name: "Um", parentKey: "two" },
          { key: "two", name: "Dois", parentKey: "one" },
        ],
        characters: [
          {
            ...validPack.characters[0],
            folderKey: "missing",
            attributes: { UNKNOWN: 1 },
          },
        ],
      }),
    );

    expect(result).toEqual({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ path: "characters[0].folderKey" }),
        expect.objectContaining({ path: "characters[0].attributes.UNKNOWN" }),
        expect.objectContaining({ path: "folders[0].parentKey" }),
      ]),
    });
  });

  it("rejects non-HTTP image URLs and broken power references", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            identity: {
              ...validPack.characters[0].identity,
              profileImage: "file:///private.png",
            },
            powers: [
              {
                id: "power-1",
                name: "Laço",
                rank: 1,
                descriptors: [],
                effects: [],
                modifiers: [],
                effectOptions: { "effect-missing": { rank: 1 } },
              },
            ],
          },
        ],
      }),
    );

    expect(result).toEqual({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].identity.profileImage",
        }),
        expect.objectContaining({
          path: "characters[0].powers[0].effectOptions.effect-missing",
        }),
      ]),
    });
  });

  it("accepts targeted modifier instances and preserves static modifier references", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            powers: [{ ...validPower, modifiers: [targetedModifier] }],
          },
        ],
      }),
    );

    expect(result).toMatchObject({ ok: true });
  });

  it("rejects targeted modifier instances that reference an unknown effect", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            powers: [
              {
                ...validPower,
                modifiers: [
                  { ...targetedModifier, appliesTo: ["missing-effect"] },
                ],
              },
            ],
          },
        ],
      }),
    );

    expect(result).toEqual({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({
          path: "characters[0].powers[0].modifiers[0].appliesTo[0]",
          message: expect.stringContaining("efeito"),
        }),
      ]),
    });
  });

  it("creates a no-write import plan with hydrated platform defaults", () => {
    const result = parseCharacterPack(serializeCharacterPack(validPack));

    expect(result).toMatchObject({
      ok: true,
      plan: {
        folders: validPack.folders,
        characters: [
          {
            folderKey: "vigilantes",
            data: {
              attributes: expect.arrayContaining([
                expect.objectContaining({ id: "AGI", value: 0 }),
              ]),
              skills: expect.arrayContaining([
                expect.objectContaining({ id: "ATLETISMO", value: 2 }),
              ]),
              defenses: {
                aparar: 0,
                esquiva: 0,
                fortitude: 0,
                resistencia: 0,
                vontade: 0,
              },
            },
          },
        ],
      },
    });
    if (!result.ok) throw new Error("expected valid import plan");
    expect(result.plan.characters[0].data).not.toHaveProperty("id");
    expect(result.plan.characters[0].data).not.toHaveProperty("userId");
    expect(validPack.characters[0].attributes).toEqual({ FOR: 4 });
  });

  it("strips power images from imported powers and nested alternatives", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            powers: [
              {
                ...validPower,
                image: {
                  url: "https://images.example/laco.png",
                  publicId: "laco",
                },
                alternatives: [
                  {
                    ...validPower,
                    id: "power-2",
                    image: {
                      url: "https://images.example/alternativa.png",
                      publicId: "alternativa",
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),
    );

    if (!result.ok) throw new Error("expected valid import plan");
    expect(result.plan.characters[0].data.powers[0]).not.toHaveProperty(
      "image",
    );
    expect(
      result.plan.characters[0].data.powers[0].alternatives?.[0],
    ).not.toHaveProperty("image");
  });

  it("whitelists portable folder and identity fields in the import plan", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        folders: [
          {
            ...validPack.folders[0],
            id: "external-folder",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-02T00:00:00.000Z",
          },
        ],
        characters: [
          {
            ...validPack.characters[0],
            identity: {
              ...validPack.characters[0].identity,
              id: "external-identity",
              userId: "external-user",
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          },
        ],
      }),
    );

    if (!result.ok) throw new Error("expected valid import plan");
    expect(result.plan.folders[0]).toEqual({
      key: "vigilantes",
      name: "Vigilantes",
      parentKey: null,
    });
    expect(result.plan.characters[0].data.identity).not.toHaveProperty("id");
    expect(result.plan.characters[0].data.identity).not.toHaveProperty(
      "userId",
    );
    expect(result.plan.characters[0].data.identity).not.toHaveProperty(
      "createdAt",
    );
  });

  it("rejects duplicate IDs in nested power alternatives", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            powers: [
              {
                ...validPower,
                alternatives: [{ ...validPower, name: "Alternativa" }],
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
          path: "characters[0].powers[0].alternatives[0].id",
        }),
      ]),
    });
  });

  it("rejects duplicate IDs across top-level powers", () => {
    const result = parseCharacterPack(
      JSON.stringify({
        ...validPack,
        characters: [
          {
            ...validPack.characters[0],
            powers: [validPower, { ...validPower, name: "Laço duplicado" }],
          },
        ],
      }),
    );

    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        expect.objectContaining({ path: "characters[0].powers[1].id" }),
      ]),
    });
  });
});
