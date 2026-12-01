"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import AttributesGrid from "@/components/pages/status/attributes-grid";
import AdvancedStatus from "@/components/pages/status/advanced-status";
import SkillsList from "@/components/pages/status/skills";
import AdvantagesSection from "@/components/pages/status/advantages";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { STATUS_COLUMNS, STATUS_PANEL } from "./status-layout";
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
    <div className="@container min-w-0 space-y-3 pb-8">
      <PageHeading
        id="status-heading"
        title="Status"
        description="Acompanhe os atributos, as defesas e as capacidades do personagem."
        actions={
          <Button
            asChild
            variant="outline"
            size="toolbar"
            className="@min-[54rem]:hidden"
          >
            <a href="#status-progression">Ir para Defesas e PP</a>
          </Button>
        }
      />
      <div className={STATUS_COLUMNS}>
        <div className="min-w-0 space-y-3">
          <AttributesGrid />
          <Card id="pericias" className={STATUS_PANEL}>
            <SkillsList />
          </Card>
        </div>
        <div className="min-w-0 space-y-3">
          <div className="min-w-0 space-y-2">
            <div
              id="status-progression"
              tabIndex={-1}
              className="scroll-mt-4 rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
            >
              <AdvancedStatus />
            </div>
            <CharacterAdvancement />
          </div>
          <Card className={STATUS_PANEL}>
            <DeferredPowersSection />
          </Card>
          <Card className={STATUS_PANEL}>
            <AdvantagesSection />
          </Card>
        </div>
      </div>
    </div>
  );
}
