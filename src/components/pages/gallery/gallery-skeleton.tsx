import cardStyles from "./character-card.module.css";
import { LoadingContent } from "@/components/ui/loading-content";
import { CharacterCardSkeleton } from "./character-card-skeleton";

export function GridSkeleton({ label = "Carregando fichas" }: { label?: string } = {}) {
  return (
    <LoadingContent label={label}>
      <div className={`${cardStyles.galleryGrid} ${cardStyles.galleryLoadingGrid}`}>
        {Array.from({ length: 4 }, (_, i) => <CharacterCardSkeleton key={i} />)}
      </div>
    </LoadingContent>
  );
}
