import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import styles from "./character-card.module.css";

export function CharacterCardSkeleton() {
  return (
    <div aria-hidden="true" className={cn(styles.card, "@container/card relative isolate min-w-0")}>
      <div className={styles.frame} />
      <div className={styles.face}>
        <div className={styles.rail} />
        <div className={styles.artPanel}>
          <div className="flex items-start justify-between gap-2 bg-primary/7 p-2.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
            <Skeleton className="h-8 w-8" />
          </div>
          <Skeleton className="aspect-square w-full shrink-0 rounded-none border-y border-primary/25" />
        </div>
      </div>
      <div className="mx-1 mb-1 flex h-11 items-center justify-between border-t border-primary/20 px-2.5">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="size-6 rounded-full" />
      </div>
    </div>
  );
}
