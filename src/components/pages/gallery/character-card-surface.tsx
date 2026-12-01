import type { ReactNode } from "react";
import { VenetianMask } from "lucide-react";
import { CharacterImage } from "@/components/ui/custom/character-image";
import { cn } from "@/lib/utils";
import styles from "./character-card.module.css";

export function CharacterCardSurface({
  heroName,
  civilName,
  powerLevel,
  profileImage,
  imagePosition,
  headingLevel: Heading = "h3",
  children,
}: {
  heroName: string;
  civilName?: string;
  powerLevel: number;
  profileImage?: string | null;
  imagePosition?: number;
  headingLevel?: "h2" | "h3";
  children?: ReactNode;
}) {
  return (
    <div
      data-character-card-surface
      className={cn(styles.surface, "relative isolate flex min-w-0 flex-1 flex-col")}
    >
      <div className={styles.frame} aria-hidden="true" />
      <div className={styles.face}>
        <div className={styles.rail} aria-hidden="true">
          <VenetianMask className="size-3.5 shrink-0 @min-[12rem]/card:size-5" />
          <div className={styles.railLabel}>
            <strong className="text-xs font-semibold">{heroName}</strong>
            {civilName && civilName !== heroName && (
              <span className="text-[10px]">{civilName}</span>
            )}
          </div>
        </div>
        <div className={styles.artPanel}>
          <MugshotArea profileImage={profileImage} imagePosition={imagePosition} heroName={heroName}>
            <div data-character-portrait-heading
              className={cn(styles.portraitHeading, "flex min-w-0 items-start justify-between gap-1.5 px-2 py-2 sm:gap-2 sm:px-2.5")}>
              <div className="min-w-0">
                <Heading className="line-clamp-2 wrap-anywhere text-sm leading-tight font-semibold tracking-tight text-foreground sm:text-base">
                  {heroName}
                </Heading>
                {civilName && civilName !== heroName && (
                  <p className="mt-0.5 truncate text-xs text-foreground/85">
                    {civilName}
                  </p>
                )}
              </div>
              <div
                className="flex min-w-8 shrink-0 flex-col items-center rounded-md border border-primary/35 bg-background/70 px-1.5 py-0.5 text-foreground"
              >
                <span className="sr-only">Nível de poder {powerLevel}</span>
                <span aria-hidden="true" className="text-[9px] font-semibold text-muted-foreground">
                  NP
                </span>
                <strong aria-hidden="true" className="text-xs leading-tight tabular-nums sm:text-sm">
                  {powerLevel}
                </strong>
              </div>
            </div>
          </MugshotArea>
        </div>
      </div>

      <div className="mx-1 mb-1 flex min-h-11 min-w-0 flex-col border-t border-primary/20 bg-linear-to-r from-card via-card to-transparent px-2 sm:px-3">
        <div className={styles.foilCorner} aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

function MugshotArea({
  profileImage,
  imagePosition,
  heroName,
  children,
}: {
  profileImage?: string | null;
  imagePosition?: number;
  heroName: string;
  children: ReactNode;
}) {
  const hasPortrait = Boolean(profileImage);
  return (
    <div
      data-character-portrait
      data-portrait-kind={hasPortrait ? "photo" : "fallback"}
      className={cn(
        "relative w-full min-h-0 overflow-hidden",
        hasPortrait ? "aspect-square shrink-0" : "flex-1",
      )}
    >
      <CharacterImage
        src={profileImage}
        alt={heroName}
        imagePosition={imagePosition}
        className={styles.portraitPhoto}
        fill
        sizes="(max-width: 360px) 90vw, (max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 16vw"
        fallback={
          <div
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center"
          >
            <VenetianMask className={styles.placeholderMask} strokeWidth={1} />
          </div>
        }
      />
      {children}
    </div>
  );
}
