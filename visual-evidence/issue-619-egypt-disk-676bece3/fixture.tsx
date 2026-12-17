import { CharacterCardSurface } from "@/components/pages/gallery/character-card-surface";
import styles from "@/components/pages/gallery/character-card.module.css";

export default function FrameReview() {
  return <main className="mx-auto w-full max-w-[50rem] p-3">
    <h1 className="mb-3 text-lg font-semibold">#619 · Egito Antigo: proposta</h1>
    <div className="grid grid-cols-2 gap-3">
      {(["illustrated", "fallback", "hidden", "custom"] as const).flatMap(kind =>
        (["modern", "egypt"] as const).map(frame =>
          <figure className="m-0 mx-auto w-full max-w-60" key={kind+frame} data-qa-frame={frame} data-qa-kind={kind}>
            <figcaption className="mb-1 text-xs">{frame==="egypt"?"Egito Antigo":"Contemporâneo"} · {kind}</figcaption>
            <div className={styles.card + " @container/card relative"} data-interactive-card>
              <CharacterCardSurface previewFrame={frame} heroName="Sentinela fictícia de nome longo para teste"
                civilName="Personagem de exemplo" powerLevel={99} favoriteColor={kind==="custom"?"#ab236a":"#415cac"}
                profileImage={kind==="fallback"?null:"/card-preview-portrait.svg"} imagePosition={35}
                hidden={kind==="hidden"}>
                <button type="button" className="my-auto w-full rounded py-2 text-sm">Ver ficha</button>
              </CharacterCardSurface>
            </div>
          </figure>
        )
      )}
    </div>
  </main>;
}
