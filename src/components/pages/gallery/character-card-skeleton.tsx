import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import styles from "./character-card.module.css";

export function CharacterCardSkeleton() {
  return (
    <div aria-hidden="true" className={cn(styles.card, "@container/card relative isolate min-w-0")}>
      <div className={cn(styles.surface, "relative isolate flex min-w-0 flex-col")}>
        <div className={styles.frame} />
        <div className={styles.face}>
          <div className={styles.rail} />
          <div className={styles.artPanel}>
            <div className="relative w-full flex-1">
              <Skeleton className="absolute inset-0 rounded-none opacity-65" />
              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="size-8" />
              </div>
            </div>
          </div>
        </div>
        <div className="mx-1 mb-1 flex h-11 items-center justify-between border-t border-primary/20 px-2.5">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="size-6 rounded-full" />
        </div>
      </div>
    </div>
  );
}
