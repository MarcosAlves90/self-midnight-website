import { LoadingContent } from "@/components/ui/loading-content";
import { CharacterCardSkeleton } from "@/components/pages/gallery/character-card-skeleton";
import { IdentityLayout } from "./identity-layout";
import {
  IdentityHeading,
  IdentitySectionLoading,
} from "./identity-loading-sections";

export function IndividualSkeleton() {
  return (
    <div className="min-w-0 space-y-6 pb-8">
      <IdentityHeading />
      <LoadingContent label="Carregando ficha">
        <IdentityLayout
          portrait={<CharacterCardSkeleton />}
          personal={<IdentitySectionLoading section="personal" />}
          biometrics={<IdentitySectionLoading section="biometrics" />}
          origin={<IdentitySectionLoading section="origin" />}
          history={<IdentitySectionLoading section="history" />}
          complications={<IdentitySectionLoading section="complications" />}
        />
      </LoadingContent>
    </div>
  );
}
