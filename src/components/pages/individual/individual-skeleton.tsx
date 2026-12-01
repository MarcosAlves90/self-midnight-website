import { Skeleton } from "@/components/ui/skeleton";
import { CharacterCardSkeleton } from "@/components/pages/gallery/character-card-skeleton";
import { IdentityLayout } from "./identity-layout";

function SectionSkeleton({ fields, tall = false }: { fields: number; tall?: boolean }) {
  return (
    <div className="@container min-w-0 rounded-xl border bg-card p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2 border-b border-border/40 pb-3">
        <Skeleton className="size-4" />
        <Skeleton className="h-5 w-32" />
      </div>
      {tall ? (
        <Skeleton className="h-[200px] w-full" />
      ) : (
        <div className="grid gap-4 @min-[20rem]:grid-cols-2">
          {Array.from({ length: fields }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function IndividualSkeleton() {
  return (
    <div role="status" aria-label="Carregando ficha" className="min-w-0 space-y-6 pb-8">
      <div aria-hidden="true" className="space-y-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <div aria-hidden="true">
        <IdentityLayout
          portrait={<CharacterCardSkeleton />}
          personal={<SectionSkeleton fields={8} />}
          biometrics={<SectionSkeleton fields={6} />}
          origin={<SectionSkeleton fields={4} />}
          history={<SectionSkeleton fields={0} tall />}
          complications={<SectionSkeleton fields={0} tall />}
        />
      </div>
    </div>
  );
}
