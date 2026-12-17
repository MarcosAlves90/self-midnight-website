"use client";

import { useRef, useState } from "react";
import { IdentityExportCard } from "@/components/pages/individual/identity-card/identity-export-card";
import { captureElementAsPng } from "@/lib/image-utils";

const frames = ["modern", "corsair", "mesozoic"] as const;
type Frame = (typeof frames)[number];
const portrait = "/card-preview-portrait.svg";

export default function PngProof() {
  const card = useRef<HTMLElement>(null);
  const [image, setImage] = useState<string | null>(portrait);
  const [status, setStatus] = useState("Ready");
  async function capture(frame: Frame) {
    const node = card.current;
    const surface = node?.querySelector("[data-character-card-surface]");
    if (!node || !surface) throw new Error("Missing real export card");
    // Fixture-only opt-in to the same attribute CharacterCardSurface emits.
    // Gallery, identity/export options and persisted frame resolver are unchanged.
    if (frame === "modern") surface.removeAttribute("data-character-card-frame");
    else surface.setAttribute("data-character-card-frame", frame);
    setStatus("Rendering");
    try {
      await document.fonts.ready;
      const png = await captureElementAsPng(node, { pixelRatio: 2 });
      const a = document.createElement("a");
      a.href = png;
      a.download = frame + (image ? "-portrait" : "-fallback") + ".png";
      a.click();
      setStatus("Downloaded");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Capture failed");
    }
  }
  return <main className="m-4">
    <h1>#619 · Existing PNG export path</h1>
    <button type="button" onClick={() => setImage(image ? null : portrait)}>Toggle portrait</button>
    {frames.map(frame => <button type="button" data-frame={frame} onClick={() => void capture(frame)} key={frame}>
      Download {frame}
    </button>)}
    <output>{status}</output>
    <IdentityExportCard cardRef={card} powerLevel={99}
      identity={{ heroName: "Sentinela fictícia de nome longo para teste", name: "Personagem de exemplo", favoriteColor: "#415cac", imagePosition: 35, profileImage: image ?? "" }} />
  </main>;
}
