"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import AttributesGrid from "@/components/pages/status/attributes-grid";
import AdvancedStatus from "@/components/pages/status/advanced-status";
import SkillsList from "@/components/pages/status/skills";
import AdvantagesSection from "@/components/pages/status/advantages";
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
    <div className="flex flex-col gap-6">
      {/* Main Grid */}
      <div className="flex flex-1 gap-4 pt-0 max-xl:flex-col">
        <div className="flex flex-col gap-4 xl:max-w-120">
          <AttributesGrid />
          <AdvancedStatus />
          <CharacterAdvancement />
        </div>
        <div className="grid min-w-0 flex-1 gap-4 xl:grid-cols-2">
          <div className="bg-muted/50 min-w-0 rounded-none p-6 h-fit border border-white/5">
            <SkillsList />
          </div>
          <div className="min-w-0 space-y-4">
            <div className="bg-muted/50 min-w-0 rounded-none p-6 h-fit border border-white/5">
              <DeferredPowersSection />
            </div>
            <div className="bg-muted/50 min-w-0 rounded-none p-6 h-fit border border-white/5">
              <AdvantagesSection />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
