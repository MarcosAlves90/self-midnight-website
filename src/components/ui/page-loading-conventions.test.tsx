import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InventorySkeleton } from "@/components/pages/inventory/inventory-skeleton";
import { IndividualSkeleton } from "@/components/pages/individual/individual-skeleton";
import { StatusSkeleton } from "@/components/pages/status/status-skeleton";
import { NotesSkeleton } from "@/components/pages/notes/notes-skeleton";
import { EncounterSkeleton } from "@/components/pages/encounter/encounter-skeleton";

describe("page loading semantics", () => {
  it.each([
    [
      InventorySkeleton,
      "Inventário",
      "Carregando inventário",
      ["Adicionar item", "Tabela"],
    ],
    [
      IndividualSkeleton,
      "Identidade",
      "Carregando ficha",
      [
        "Edite o retrato, os dados e a história do personagem.",
        "Dados pessoais",
        "Codinome",
        "Idade",
        "Grupos e origem",
        "História",
        "Complicações",
      ],
    ],
    [
      StatusSkeleton,
      "Status",
      "Carregando status",
      [
        "Atributos",
        "Força",
        "Perícias",
        "Progressão",
        "Defesas",
        "Poderes",
        "Vantagens",
      ],
    ],
    [
      NotesSkeleton,
      "Anotações",
      "Carregando anotações",
      ["Nova nota", "Todas as pastas"],
    ],
    [EncounterSkeleton, "Mesas", "Carregando mesas", ["Mesas disponíveis"]],
  ] as const)(
    "renders known text and decorates missing values for %s",
    (Fallback, title, label, known) => {
      const markup = renderToStaticMarkup(<Fallback />);
      expect(markup).toMatch(new RegExp(`<h1[^>]*>${title}</h1>`));
      expect(markup.split(`aria-label="${label}"`)).toHaveLength(2);
      expect(markup).toContain('aria-busy="true"');
      known.forEach((value) => expect(markup).toContain(value));
      for (const token of markup.match(
        /<div[^>]*data-slot="skeleton"[^>]*>/g,
      ) ?? []) {
        expect(token).toContain('aria-hidden="true"');
        expect(token).toContain("motion-safe:animate-pulse");
        expect(token).not.toContain("tabindex");
      }
      for (const control of markup.match(/<(?:button|input)\b[^>]*>/g) ?? []) {
        expect(control).toMatch(/\bdisabled/);
      }
    },
  );
});
