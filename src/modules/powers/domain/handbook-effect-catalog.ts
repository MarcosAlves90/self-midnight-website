/** Printed Deluxe Hero's Handbook, Chapter 6, Powers effect tables pp. 146–147.
 *  Values here identify the source's pricing model, not proof of runtime support.
 */
export type EffectBasePrice =
  | { kind: "fixed-rate"; pointsPerRank: number }
  | { kind: "option-rate"; allowedRates: readonly number[]; exhaustiveBaseRate?: true }
  | { kind: "trait-rate" };

type HandbookEffect = {
  heading: string;
  page: 146 | 147;
  price: EffectBasePrice;
};
const fixed = (heading: string, pointsPerRank: number, page: HandbookEffect["page"] = 146): HandbookEffect =>
  ({ heading, page, price: { kind: "fixed-rate", pointsPerRank } });
const option = (heading: string, allowedRates: readonly number[], page: HandbookEffect["page"] = 146): HandbookEffect =>
  ({ heading, page, price: { kind: "option-rate", allowedRates } });

export const HANDBOOK_EFFECTS = {
  aflicao: fixed("Affliction", 1),
  alongamento: fixed("Elongation", 1),
  ambiente: option("Environment", [1, 2]),
  camuflagem: fixed("Concealment", 2),
  caracteristica: fixed("Feature", 1),
  "caracteristica-aumentada": { heading: "Enhanced Trait", page: 146, price: { kind: "trait-rate" } },
  compreender: fixed("Comprehend", 2),
  comunicacao: fixed("Communication", 4),
  "controle-sorte": fixed("Luck Control", 3),
  crescimento: fixed("Growth", 2),
  criar: fixed("Create", 2),
  cura: fixed("Healing", 2),
  dano: fixed("Damage", 1),
  deflexao: fixed("Deflect", 1),
  encolhimento: fixed("Shrinking", 2, 147),
  enfraquecer: fixed("Weaken", 1, 147),
  escavacao: fixed("Burrowing", 1),
  ilusao: option("Illusion", [1, 2, 3, 4, 5]),
  imortalidade: fixed("Immortality", 2),
  imunidade: fixed("Immunity", 1),
  intangibilidade: fixed("Insubstantial", 5),
  invocar: fixed("Summon", 2, 147),
  "leitura-mental": fixed("Mind Reading", 2),
  "membros-extras": fixed("Extra Limbs", 1),
  morfar: fixed("Morph", 5),
  "mover-objeto": fixed("Move Object", 2),
  movimento: fixed("Movement", 2),
  natacao: fixed("Swimming", 1, 147),
  nulificar: fixed("Nullify", 1),
  protecao: fixed("Protection", 1),
  rapidez: fixed("Quickness", 1),
  regeneracao: fixed("Regeneration", 1),
  salto: fixed("Leaping", 1),
  sentidos: fixed("Senses", 1, 147),
  "sentido-remoto": option("Remote Sensing", [1, 2, 3, 4, 5]),
  teleporte: fixed("Teleport", 2, 147),
  transformacao: {
    heading: "Transform", page: 147,
    price: { kind: "option-rate", allowedRates: [2, 3, 4, 5], exhaustiveBaseRate: true },
  },
  variavel: fixed("Variable", 7, 147),
  velocidade: fixed("Speed", 1, 147),
  voo: fixed("Flight", 2),
} as const satisfies Readonly<Record<string, HandbookEffect>>;

/** First page of each printed, full effect description, distinct from the summary table. */
export const HANDBOOK_EFFECT_DESCRIPTION_PAGES = {
  aflicao: 149, escavacao: 151, comunicacao: 151, compreender: 152,
  camuflagem: 153, criar: 154, dano: 156, deflexao: 157,
  alongamento: 158, "caracteristica-aumentada": 158, ambiente: 159,
  "membros-extras": 160, caracteristica: 160, voo: 161, crescimento: 162,
  cura: 162, ilusao: 163, imortalidade: 164, imunidade: 165,
  intangibilidade: 166, salto: 167, "controle-sorte": 167,
  "leitura-mental": 169, morfar: 170, "mover-objeto": 171,
  movimento: 172, nulificar: 173, protecao: 174, rapidez: 174,
  regeneracao: 175, "sentido-remoto": 175, sentidos: 176, encolhimento: 180,
  velocidade: 180, invocar: 180, natacao: 183, teleporte: 183,
  transformacao: 184, variavel: 184, enfraquecer: 186,
} as const satisfies Readonly<Record<keyof typeof HANDBOOK_EFFECTS, number>>;

/** Examples printed next to the effects are not additional base effects for purchase. */
export const HANDBOOK_DERIVED_EXAMPLES = {
  Blast: { base: "dano", note: "Dano com alcance à distância" },
  Dazzle: { base: "aflicao", note: "Aflição sensorial construída com modificadores" },
  "Force Field": { base: "protecao", note: "Proteção sustentada" },
  Invisibility: { base: "camuflagem", note: "Camuflagem por sentidos escolhidos" },
  "Mental Blast": { base: "dano", note: "Dano por Percepção com resistência alternativa" },
  "Mind Control": { base: "aflicao", note: "Aflição por Percepção" },
  Strike: { base: "dano", note: "Dano de perto" },
} as const satisfies Readonly<Record<string, { base: keyof typeof HANDBOOK_EFFECTS; note: string }>>;

export function getHandbookEffect(effectId: string): (HandbookEffect & { descriptionPage: number }) | undefined {
  if (!Object.hasOwn(HANDBOOK_EFFECTS, effectId)) return;
  const id = effectId as keyof typeof HANDBOOK_EFFECTS;
  return { ...HANDBOOK_EFFECTS[id], descriptionPage: HANDBOOK_EFFECT_DESCRIPTION_PAGES[id] };
}
