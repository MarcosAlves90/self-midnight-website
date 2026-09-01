import { Suspense, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";

export function GalleryDialogSkeleton({
  label = "Carregando diálogo",
}: {
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4"
    >
      <div className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 shadow-lg">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-10 w-full" />
        <div className="flex justify-end gap-2">
          <Skeleton className="h-10 w-20" />
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
    </div>
  );
}

export function GalleryDialogBoundary({
  children,
  label = "Carregando diálogo",
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <Suspense fallback={<GalleryDialogSkeleton label={label} />}>
      {children}
    </Suspense>
  );
}
