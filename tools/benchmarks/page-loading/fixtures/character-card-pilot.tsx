import { CharacterCardSurface } from "@/components/pages/gallery/character-card-surface";
import card from "@/components/pages/gallery/character-card.module.css";

export default function QACardAppearance() {
  return <main className="mx-auto grid w-full max-w-4xl grid-cols-2 gap-2 p-3 sm:gap-4">
    {([false, true] as const).flatMap((hidden) => (["modern", "corsair"] as const).map((frame) => (
      <article key={frame + String(hidden)} data-qa-frame={frame} data-qa-hidden={hidden} className={card.card + " @container/card relative"}>
        <CharacterCardSurface
          previewFrame={frame} hidden={hidden} heroName="Sentinela fictícia com codinome longo"
          civilName="Pessoa fictícia" powerLevel={99} favoriteColor="#415cac">
          <button type="button" className="min-h-11 text-left text-sm">Abrir ficha</button>
        </CharacterCardSurface>
      </article>
    )))}
  </main>;
}
