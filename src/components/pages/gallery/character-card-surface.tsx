import type { CSSProperties, ReactNode } from "react";
import { EyeOff, VenetianMask } from "lucide-react";
import { CharacterImage } from "@/components/ui/custom/character-image";
import type { CardPresentation } from "@/modules/character-card-appearance/domain/card-presentation";
import { cn } from "@/lib/utils";
import { CardOrnaments } from "./card-ornaments";
import styles from "./character-card.module.css";

export function CharacterCardSurface({
  heroName,
  civilName,
  powerLevel,
  profileImage,
  imagePosition,
  favoriteColor,
  headingLevel: Heading = "h3",
  exportPortrait = false,
  hidden = false,
  previewFrame,
  previewPresentation,
  children,
}: {
  heroName: string;
  civilName?: string;
  powerLevel: number;
  profileImage?: string | null;
  imagePosition?: number;
  favoriteColor?: string;
  headingLevel?: "h2" | "h3";
  exportPortrait?: boolean;
  hidden?: boolean;
  /** Trusted art-review input, never sourced from a persisted template. */
  previewFrame?: "modern" | "corsair" | "egypt" | "glacial";
  /** Resolved, validated presentation; only the isolated preview supplies it today. */
  previewPresentation?: CardPresentation;
  children?: ReactNode;
}) {
  const color = (previewPresentation ? previewPresentation.accentColor : favoriteColor)?.trim();
  const frame = previewPresentation?.frame ?? previewFrame;
  const accentStyle = color && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)
    ? ({ "--character-card-accent": color } as CSSProperties)
    : undefined;

  const RailIcon = hidden ? EyeOff : VenetianMask;
  const layout = previewPresentation?.layout ?? "classic";
  const title = <CardHeading Heading={Heading} heroName={heroName} civilName={civilName}
    powerLevel={powerLevel} docked={layout !== "classic"} />;

  return (
    <div
      data-character-card-surface
      data-character-card-hidden={hidden || undefined}
      data-character-card-frame={frame === "corsair" || frame === "egypt" || frame === "glacial" ? frame : undefined}
      style={accentStyle}
      className={cn(styles.surface, "relative isolate")}
    >
      <div className={styles.frame} aria-hidden="true" />
      <div className={styles.face}>
        <div className={styles.rail} aria-hidden="true">
          <RailIcon className={styles.railIcon} />
          <div data-character-rail-label className={styles.railLabel}>
            <strong className="text-xs font-semibold">{heroName}</strong>
            {civilName && civilName !== heroName && (
              <span className="text-[10px]">{civilName}</span>
            )}
          </div>
        </div>
        <div className={styles.artPanel} data-title-placement={layout === "classic" ? undefined : layout}>
          {layout === "title-top" ? title : null}
          <MugshotArea profileImage={profileImage} imagePosition={imagePosition} heroName={heroName}
            exportPortrait={exportPortrait} containPortrait={previewPresentation?.portraitFit === "contain"}>
            {layout === "classic" ? title : null}
          </MugshotArea>
          {layout === "title-bottom" ? title : null}
          {previewPresentation ? <CardOrnaments values={previewPresentation.ornaments} /> : null}
        </div>
      </div>

      <div className={styles.foilCorner} aria-hidden="true" />
      <div data-character-card-footer className={cn(styles.footer, "flex min-w-0 flex-col border-t")}>
        {children}
      </div>
    </div>
  );
}

function CardHeading({ Heading, heroName, civilName, powerLevel, docked }: {
  Heading: "h2" | "h3";
  heroName: string;
  civilName?: string;
  powerLevel: number;
  docked: boolean;
}) {
  return (
    <div data-character-portrait-heading
      className={cn(docked ? styles.dockedHeading : styles.portraitHeading, "flex min-w-0 items-start justify-between gap-1.5 @min-[12rem]/card:gap-2")}>
      <div className="min-w-0">
        <Heading className={cn(styles.heroName, "line-clamp-2 wrap-anywhere text-sm leading-tight font-semibold tracking-tight text-foreground @min-[12rem]/card:text-base")}>
          {heroName}
        </Heading>
        {civilName && civilName !== heroName && (
          <p className={cn(docked && styles.dockedCivilName, "mt-0.5 truncate text-xs text-foreground/85")}>
            {civilName}
          </p>
        )}
      </div>
      <div
        className={cn(styles.powerBadge, "flex min-w-8 shrink-0 flex-col items-center rounded-md border bg-background/70 px-1.5 py-0.5 text-foreground")}
      >
        <span className="sr-only">Nível de poder {powerLevel}</span>
        <span aria-hidden="true" className="text-[9px] font-semibold text-muted-foreground">
          NP
        </span>
        <strong aria-hidden="true" className={cn(styles.powerValue, "text-xs leading-tight tabular-nums @min-[12rem]/card:text-sm")}>
          {powerLevel}
        </strong>
      </div>
    </div>
  );
}

function MugshotArea({
  profileImage,
  imagePosition,
  heroName,
  exportPortrait,
  containPortrait,
  children,
}: {
  profileImage?: string | null;
  imagePosition?: number;
  heroName: string;
  exportPortrait: boolean;
  containPortrait: boolean;
  children: ReactNode;
}) {
  const hasPortrait = Boolean(profileImage);
  return (
    <div
      data-character-portrait
      data-portrait-kind={hasPortrait ? "photo" : "fallback"}
      className="relative min-h-0 w-full flex-1 overflow-hidden"
    >
      <CharacterImage
        src={profileImage}
        alt={heroName}
        className={containPortrait ? "object-contain" : undefined}
        imagePosition={imagePosition}
        fill
        loading={exportPortrait ? "eager" : undefined}
        sizes={exportPortrait ? "256px" : "(max-width: 359px) 14rem, (max-width: 767px) min(50vw, 14rem), (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 16vw"}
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
