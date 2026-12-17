import { CharacterCardSurface } from "@/components/pages/gallery/character-card-surface";
import style from "@/components/pages/gallery/character-card.module.css";

export default async function Stress({ searchParams }:{searchParams: Promise<Record<string, string | string[] | undefined>>}) {
 const params=await searchParams;
 const requested=Number(params.count);
 const count=[3,20,50,100].includes(requested)?requested:3;
 const frame=params.frame==="glacial"?"glacial":"modern";
 return <main className="mx-auto w-full max-w-[85rem] p-3"><h1>Fixture {frame} · {count}</h1>
  <ul className={style.galleryGrid}>
   {Array.from({length:count},(_,i)=><li className={style.card+" @container/card relative"} data-interactive-card key={i}>
      <CharacterCardSurface previewFrame={frame} heroName={"Sentinela fictícia "+i}
        civilName="Nome de exemplo" powerLevel={99} profileImage={i%3?"/card-preview-portrait.svg":null}
        favoriteColor={i%2?"#415cac":"#ab236a"} hidden={i%5===0}>
        <button type="button" className="py-2">Ver ficha</button>
      </CharacterCardSurface>
   </li>)}
  </ul></main>;
}
