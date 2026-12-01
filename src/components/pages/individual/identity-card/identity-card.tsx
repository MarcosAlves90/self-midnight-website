import React from "react";
import { CharacterCardSurface } from "@/components/pages/gallery/character-card-surface";
import styles from "@/components/pages/gallery/character-card.module.css";
import { useIdentityField } from "@/hooks/use-identity-field";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { cn } from "@/lib/utils";

export const IdentityCard = React.memo(function IdentityCard() {
  const name = useIdentityField("name")?.trim();
  const heroName = useIdentityField("heroName")?.trim() || name || "Ficha sem nome";
  const favoriteColor = useIdentityField("favoriteColor");
  const profileImage = useIdentityField("profileImage");
  const imagePosition = useIdentityField("imagePosition");
  const { state } = useCharacterSheet();

  return (
    <article
      aria-label="Cartão do personagem"
      data-character-card
      className={cn(styles.card, "@container/card relative flex min-w-0 flex-col")}
    >
      <CharacterCardSurface
        heroName={heroName}
        civilName={name}
        favoriteColor={favoriteColor}
        profileImage={profileImage}
        imagePosition={imagePosition}
        powerLevel={state?.status.powerLevel ?? 0}
        headingLevel="h2"
      />
    </article>
  );
});
