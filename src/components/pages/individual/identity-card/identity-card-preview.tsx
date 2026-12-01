import type { Ref } from "react";
import { CharacterCardSurface } from "@/components/pages/gallery/character-card-surface";
import styles from "@/components/pages/gallery/character-card.module.css";
import type { IdentityData } from "@/lib/types/character";
import { cn } from "@/lib/utils";

export type IdentityCardData = Pick<
  IdentityData,
  "favoriteColor" | "heroName" | "name" | "profileImage" | "imagePosition"
>;

export function IdentityCardPreview({
  identity,
  powerLevel,
  cardRef,
  forExport = false,
}: {
  identity: IdentityCardData;
  powerLevel: number;
  cardRef?: Ref<HTMLElement>;
  forExport?: boolean;
}) {
  const name = identity.name?.trim();
  const heroName = identity.heroName?.trim() || name || "Ficha sem nome";

  return (
    <article
      ref={cardRef}
      aria-label="Cartão do personagem"
      data-character-card
      className={cn(styles.card, "@container/card relative")}
    >
      <CharacterCardSurface
        heroName={heroName}
        civilName={name}
        favoriteColor={identity.favoriteColor}
        profileImage={identity.profileImage}
        imagePosition={identity.imagePosition}
        powerLevel={powerLevel}
        headingLevel="h2"
        exportPortrait={forExport}
      />
    </article>
  );
}
