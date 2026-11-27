"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import AttributesGrid from "@/components/pages/status/attributes-grid";
import AdvancedStatus from "@/components/pages/status/advanced-status";
import SkillsList from "@/components/pages/status/skills";
import AdvantagesSection from "@/components/pages/status/advantages";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeading } from "@/components/ui/page-heading";
import { CharacterAdvancement } from "./character-advancement";

const PowersSection = dynamic(() => import("@/modules/powers/ui"), {
  ssr: false,
  loading: () => <PowersSectionFallback />,
});

function PowersSectionFallback() {
  return (
    <div role="status" aria-label="Carregando poderes" className="space-y-3">
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-12 w-full" />
    </div>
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
    <div className="@container min-w-0 space-y-4 pb-8">
      <PageHeading
        id="status-heading"
        title="Status"
        description="Acompanhe os atributos, as defesas e as capacidades do personagem."
        actions={
          <Button
            asChild
            variant="outline"
            size="toolbar"
            className="@min-[55rem]:hidden"
          >
            <a href="#pericias">Ir para Perícias</a>
          </Button>
        }
      />
      <AttributesGrid />
      <div className="grid min-w-0 items-start gap-4 @min-[55rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="min-w-0 space-y-4">
          <AdvancedStatus />
          <CharacterAdvancement />
        </div>
        <Card
          id="pericias"
          tabIndex={-1}
          className="min-w-0 scroll-mt-4 p-3 focus-visible:outline-2 focus-visible:outline-ring sm:p-5"
        >
          <SkillsList />
        </Card>
      </div>
      <Card className="min-w-0 p-3 sm:p-5">
        <DeferredPowersSection />
      </Card>
      <Card className="min-w-0 p-3 sm:p-5">
        <AdvantagesSection />
      </Card>
    </div>
  );
}
