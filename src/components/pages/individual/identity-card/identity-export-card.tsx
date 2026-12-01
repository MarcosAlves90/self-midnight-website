import type { Ref } from "react";
import { IdentityCardPreview, type IdentityCardData } from "./identity-card-preview";

export function IdentityExportCard({
  identity,
  powerLevel,
  cardRef,
}: {
  identity: IdentityCardData;
  powerLevel: number;
  cardRef: Ref<HTMLElement>;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 -left-[100vw] w-[320px]"
    >
      <IdentityCardPreview identity={identity} powerLevel={powerLevel} cardRef={cardRef} forExport />
    </div>
  );
}
