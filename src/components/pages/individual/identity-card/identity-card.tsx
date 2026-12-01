import React from "react";
import { useIdentityField } from "@/hooks/use-identity-field";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { IdentityCardPreview } from "./identity-card-preview";

export const IdentityCard = React.memo(function IdentityCard() {
  const name = useIdentityField("name");
  const heroName = useIdentityField("heroName");
  const favoriteColor = useIdentityField("favoriteColor");
  const profileImage = useIdentityField("profileImage");
  const imagePosition = useIdentityField("imagePosition");
  const { state } = useCharacterSheet();

  return (
    <IdentityCardPreview
      identity={{ name, heroName, favoriteColor, profileImage, imagePosition }}
      powerLevel={state?.status.powerLevel ?? 0}
    />
  );
});
