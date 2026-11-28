export type SceneSearchDifficulty = "ordinary" | "obscure" | "well-hidden";
export type SearchAreaUnit = "square-feet" | "square-yards" | "square-miles";

export interface SceneSearchOptions {
  difficulty: SceneSearchDifficulty;
  gmDifficulty?: number;
  area?: { value: number; unit: SearchAreaUnit };
}

export const defaultSceneSearchOptions: SceneSearchOptions = {
  difficulty: "ordinary",
};

// Handbook p. 11: the values run from distance rank -5 to rank 18.
// The p. 123 search rule compares the given area value to a linear value
// in the *same named unit*, then adds two ranks to estimate time.
const DISTANCE_FEET = [
  0.5, 1, 3, 6, 15, 30, 60, 120, 250, 500, 900, 1800, 2640, 5280, 10560, 21120,
  42240, 84480, 158400, 316800, 633600, 1320000, 2640000, 5280000,
] as const;
const TIME_LABELS = [
  "meio segundo",
  "1 segundo",
  "3 segundos",
  "6 segundos",
  "12 segundos",
  "30 segundos",
  "1 minuto",
  "2 minutos",
  "4 minutos",
  "8 minutos",
  "15 minutos",
  "30 minutos",
  "1 hora",
  "2 horas",
  "4 horas",
  "8 horas",
  "16 horas",
  "1 dia",
  "2 dias",
  "4 dias",
  "1 semana",
  "2 semanas",
  "1 mês",
  "2 meses",
] as const;
const LINEAR_FEET = {
  "square-feet": 1,
  "square-yards": 3,
  "square-miles": 5280,
} as const;

export function resolveSceneSearch(
  input: SceneSearchOptions = defaultSceneSearchOptions,
) {
  if (
    !(["ordinary", "obscure", "well-hidden"] as const).includes(
      input.difficulty,
    )
  )
    throw new Error("A dificuldade da busca é inválida.");
  const custom = input.gmDifficulty;
  if (
    custom !== undefined &&
    (input.difficulty !== "well-hidden" ||
      !Number.isSafeInteger(custom) ||
      custom < 25 ||
      custom > 100)
  )
    throw new Error(
      "A CD escolhida pelo mestre deve ser pelo menos 25 para uma pista muito escondida.",
    );
  const dc =
    input.difficulty === "ordinary"
      ? 10
      : input.difficulty === "obscure"
        ? 20
        : (custom ?? 25);
  if (!input.area) return { dc };
  const { value, unit } = input.area;
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    !Object.hasOwn(LINEAR_FEET, unit)
  )
    throw new Error("A área da busca é inválida.");
  const feet = value * LINEAR_FEET[unit];
  const index = DISTANCE_FEET.findIndex((max) => feet <= max);
  if (index < 0)
    throw new Error(
      "Áreas acima de 1.000 milhas quadradas precisam de adjudicação pelo mestre.",
    );
  return { dc, timeRank: index - 3, timeLabel: TIME_LABELS[index] };
}
