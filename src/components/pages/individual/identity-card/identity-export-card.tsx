import type { Ref } from "react";
import type { IdentityData } from "@/lib/types/character";
import { CharacterImage } from "@/components/ui/custom/character-image";
import {
  IdentityCardFrame,
  IdentityCardLegend,
  IdentityPortraitFrame,
} from "./identity-card-frame";

export function IdentityExportCard({
  identity,
  cardRef,
}: {
  identity: Pick<
    IdentityData,
    "favoriteColor" | "heroName" | "name" | "profileImage" | "imagePosition"
  >;
  cardRef: Ref<HTMLDivElement>;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 -left-[100vw] w-[320px]"
    >
      <IdentityCardFrame ref={cardRef} favoriteColor={identity.favoriteColor}>
        <div className="space-y-1 bg-black/20 px-4 py-3">
          <p className="text-xs font-medium text-muted-foreground">Codinome</p>
          <p className="wrap-anywhere text-xl font-semibold text-foreground">
            {identity.heroName || "Sem codinome"}
          </p>
        </div>
        <IdentityPortraitFrame>
          {identity.profileImage && (
            <CharacterImage
              src={identity.profileImage}
              alt=""
              imagePosition={identity.imagePosition}
              fill
              sizes="320px"
              loading="eager"
            />
          )}
        </IdentityPortraitFrame>
        <IdentityCardLegend />
        <div className="space-y-1 px-4 py-3">
          <p className="text-xs font-medium text-muted-foreground">
            Nome civil
          </p>
          <p className="wrap-anywhere text-base font-semibold text-foreground">
            {identity.name || "Sem nome civil"}
          </p>
        </div>
      </IdentityCardFrame>
    </div>
  );
}
