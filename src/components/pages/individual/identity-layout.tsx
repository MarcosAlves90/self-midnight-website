import type { ReactNode } from "react";

interface IdentityLayoutProps {
  portrait: ReactNode;
  personal: ReactNode;
  biometrics: ReactNode;
  origin: ReactNode;
  history: ReactNode;
  complications: ReactNode;
}

/** Keep visual, reading, and tab order aligned at every container width. */
export function IdentityLayout({
  portrait,
  personal,
  biometrics,
  origin,
  history,
  complications,
}: IdentityLayoutProps) {
  return (
    <div className="@container space-y-4">
      <div className="grid min-w-0 gap-4 @min-[46rem]:grid-cols-[minmax(14rem,19rem)_minmax(0,1fr)]">
        <div className="mx-auto w-full min-w-0 max-w-[14rem] self-start md:max-w-[19rem]">
          {portrait}
        </div>
        {personal}
      </div>
      <div className="grid min-w-0 gap-4 @min-[44rem]:grid-cols-2">
        {biometrics}
        {origin}
      </div>
      <div className="grid min-w-0 gap-4 @min-[52rem]:grid-cols-2">
        {history}
        {complications}
      </div>
    </div>
  );
}
