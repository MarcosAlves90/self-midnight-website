"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useRef, useState } from "react";

import { IdentitySectionLoading } from "./identity-loading-sections";

const BiometricData = dynamic(
  () =>
    import("@/components/pages/individual/biometric-data").then(
      (module) => module.BiometricData,
    ),
  {
    ssr: false,
    loading: () => <IdentitySectionLoading section="biometrics" />,
  },
);
const PersonalData = dynamic(
  () =>
    import("@/components/pages/individual/personal-data").then(
      (module) => module.PersonalData,
    ),
  { ssr: false, loading: () => <IdentitySectionLoading section="personal" /> },
);
const ConfidentialFileSection = dynamic(
  () =>
    import("@/components/pages/individual/confidential-file").then(
      (module) => module.ConfidentialFileSection,
    ),
  { ssr: false, loading: () => <IdentitySectionLoading section="origin" /> },
);
const HistorySection = dynamic(
  () =>
    import("@/components/pages/individual/history-data").then(
      (module) => module.HistorySection,
    ),
  { ssr: false, loading: () => <IdentitySectionLoading section="history" /> },
);
const ComplicationsSection = dynamic(
  () =>
    import("@/components/pages/individual/complications").then(
      (module) => module.ComplicationsSection,
    ),
  {
    ssr: false,
    loading: () => <IdentitySectionLoading section="complications" />,
  },
);

function DeferredSection({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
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
    <div
      ref={containerRef}
      aria-busy={!shouldRender}
      className="flex min-w-0 flex-col [&>*]:flex-1"
    >
      {shouldRender ? children : fallback}
    </div>
  );
}

export function BiometricDataLazy() {
  return (
    <DeferredSection fallback={<IdentitySectionLoading section="biometrics" />}>
      <BiometricData />
    </DeferredSection>
  );
}

export function PersonalDataLazy(
  props: React.ComponentProps<typeof PersonalData>,
) {
  return (
    <DeferredSection fallback={<IdentitySectionLoading section="personal" />}>
      <PersonalData {...props} />
    </DeferredSection>
  );
}

export function ConfidentialFileLazy() {
  return (
    <DeferredSection fallback={<IdentitySectionLoading section="origin" />}>
      <ConfidentialFileSection />
    </DeferredSection>
  );
}

export function HistoryLazy() {
  return (
    <DeferredSection fallback={<IdentitySectionLoading section="history" />}>
      <HistorySection />
    </DeferredSection>
  );
}

export function ComplicationsLazy() {
  return (
    <DeferredSection
      fallback={<IdentitySectionLoading section="complications" />}
    >
      <ComplicationsSection />
    </DeferredSection>
  );
}
