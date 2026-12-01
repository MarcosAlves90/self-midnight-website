"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useRef, useState } from "react";

const SectionFallback = () => (
  <div
    className="min-h-32 flex-1 animate-pulse rounded-xl border bg-card/60"
    aria-hidden="true"
  />
);

const BiometricData = dynamic(
  () =>
    import("@/components/pages/individual/biometric-data").then(
      (module) => module.BiometricData,
    ),
  { ssr: false, loading: SectionFallback },
);
const PersonalData = dynamic(
  () =>
    import("@/components/pages/individual/personal-data").then(
      (module) => module.PersonalData,
    ),
  { ssr: false, loading: SectionFallback },
);
const ConfidentialFileSection = dynamic(
  () =>
    import("@/components/pages/individual/confidential-file").then(
      (module) => module.ConfidentialFileSection,
    ),
  { ssr: false, loading: SectionFallback },
);
const HistorySection = dynamic(
  () =>
    import("@/components/pages/individual/history-data").then(
      (module) => module.HistorySection,
    ),
  { ssr: false, loading: SectionFallback },
);
const ComplicationsSection = dynamic(
  () =>
    import("@/components/pages/individual/complications").then(
      (module) => module.ComplicationsSection,
    ),
  { ssr: false, loading: SectionFallback },
);

function DeferredSection({ children }: { children: React.ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(
    () => typeof window === "undefined" || !("IntersectionObserver" in window),
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShouldRender(true);
        observer.disconnect();
      },
      { rootMargin: "0px 0px" },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} aria-busy={!shouldRender} className="flex min-w-0 flex-col [&>*]:flex-1">
      {shouldRender ? children : <SectionFallback />}
    </div>
  );
}

export function BiometricDataLazy() {
  return <DeferredSection><BiometricData /></DeferredSection>;
}

export function PersonalDataLazy(props: React.ComponentProps<typeof PersonalData>) {
  return <DeferredSection><PersonalData {...props} /></DeferredSection>;
}

export function ConfidentialFileLazy() {
  return <DeferredSection><ConfidentialFileSection /></DeferredSection>;
}

export function HistoryLazy() {
  return <DeferredSection><HistorySection /></DeferredSection>;
}

export function ComplicationsLazy() {
  return <DeferredSection><ComplicationsSection /></DeferredSection>;
}
