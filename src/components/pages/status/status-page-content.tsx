"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import AttributesGrid from "@/components/pages/status/attributes-grid";
import AdvancedStatus from "@/components/pages/status/advanced-status";
import SkillsList from "@/components/pages/status/skills";
import AdvantagesSection from "@/components/pages/status/advantages";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { CharacterAdvancement } from "./character-advancement";

const PowersSection = dynamic(() => import("@/modules/powers/ui"), {
  ssr: false,
  loading: () => <PowersSectionFallback />,
});

function PowersSectionFallback() {
  return (
    <div className="min-h-48 animate-pulse rounded-lg border border-border/40 bg-muted/10" />
  );
}

function DeferredPowersSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(
    () => typeof window === "undefined" || !("IntersectionObserver" in window),
  );

  useEffect(() => {
    if (shouldLoad) return;

    const section = sectionRef.current;
    if (!section) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <div ref={sectionRef}>
      {shouldLoad ? <PowersSection /> : <PowersSectionFallback />}
    </div>
  );
}

export default function StatusPageContent() {
  return (
    <div className="min-w-0 space-y-6 pb-8">
      <PageHeading
        id="status-heading"
        title="Status"
        description="Acompanhe os atributos, as defesas e as capacidades do personagem."
      />
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(18rem,1fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4">
          <AttributesGrid />
          <AdvancedStatus />
          <CharacterAdvancement />
        </div>
        <div className="grid min-w-0 items-start gap-4 2xl:grid-cols-2">
          <Card className="min-w-0 p-3 sm:p-5">
            <SkillsList />
          </Card>
          <div className="min-w-0 space-y-4">
            <Card className="min-w-0 p-3 sm:p-5">
              <DeferredPowersSection />
            </Card>
            <Card className="min-w-0 p-3 sm:p-5">
              <AdvantagesSection />
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
