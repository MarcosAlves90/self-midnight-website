import type { CSSProperties } from "react";
import type { CardPresentation } from "@/modules/character-card-appearance/domain/card-presentation";
import styles from "./character-card.module.css";

type Ornament = CardPresentation["ornaments"][number];

const GRADIENT_ANGLES = {
  top: "0deg", right: "90deg", bottom: "180deg", left: "270deg",
} as const;

const MOTIF_PATHS = {
  rosette: "M12 2Q15 8 16 8Q19 7 22 7Q21 12 17 13Q22 17 20 21Q15 21 12 16Q9 21 4 21Q2 17 7 13Q3 12 2 7Q5 7 8 8Q9 8 12 2Z",
  compass: "M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9Z M12 7V17 M7 12H17",
  knot: "M7 7Q4 4 3 7T7 12L15 17Q20 20 21 17T17 12L9 7Q4 4 3 7 M17 7Q20 4 21 7T17 12L9 17Q4 20 3 17T7 12L15 7Q20 4 21 7",
  circuit: "M3 5H8L12 9H21 M3 19H8L12 15H21 M13 9V15 M3 12H8",
} as const;

const DIAMOND = "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)";

function OrnamentGraphic({ value }: { value: Ornament }) {
  // Template coordinates are percentages inside this isolated strip, not the card.
  const geometry: CSSProperties = {
    position: "absolute", insetInlineStart: value.x + "%", top: value.y + "%",
    inlineSize: value.width + "%", height: value.height + "%", opacity: value.opacity,
  };
  if (value.type === "motif") {
    return <svg style={geometry} viewBox="0 0 24 24" preserveAspectRatio="none" focusable="false">
      <path d={MOTIF_PATHS[value.motif]} fill="none" stroke={value.color} strokeWidth={1.4} />
    </svg>;
  }
  if (value.type === "gradient") {
    return <span style={{
      ...geometry, backgroundImage: `linear-gradient(${GRADIENT_ANGLES[value.direction]}, ${value.from}, ${value.to})`,
    }} />;
  }
  return <span style={{
    ...geometry, backgroundColor: value.color,
    ...(value.shape === "circle" ? { borderRadius: "50%" }
      : value.shape === "diamond" ? { clipPath: DIAMOND }
        : value.shape === "line" ? { clipPath: "inset(45% 0)" } : {}),
  }} />;
}

/** Inert slot below portrait content, apart from information, privacy and action planes. */
export function CardOrnaments({ values }: { values: CardPresentation["ornaments"] }) {
  if (!values.some((item) => item.opacity > 0)) return null;
  return <div data-card-ornaments aria-hidden="true" className={styles.decorationStrip}>
    {values.map((value, index) => value.opacity > 0 ? <OrnamentGraphic key={index} value={value} /> : null)}
  </div>;
}
