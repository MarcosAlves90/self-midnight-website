"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

interface HubCollapsibleSectionProps {
  isOpen: boolean;
  onToggle: () => void;
  icon: ReactNode;
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}

export function HubCollapsibleSection({
  isOpen,
  onToggle,
  icon,
  title,
  actions,
  children,
}: HubCollapsibleSectionProps) {
  return (
    <Collapsible open={isOpen} onOpenChange={onToggle}>
      <Card className="min-w-0 gap-0 py-0">
        <div className="flex min-w-0 items-center gap-1 px-1">
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="group h-auto min-h-11 min-w-0 flex-1 justify-start gap-2 px-2 text-left whitespace-normal"
            >
              <span className="shrink-0 text-primary" aria-hidden="true">
                {icon}
              </span>
              <span className="min-w-0 grow wrap-anywhere">{title}</span>
              <ChevronDown
                className="shrink-0 text-muted-foreground group-data-[state=open]:rotate-180"
                aria-hidden="true"
              />
            </Button>
          </CollapsibleTrigger>
          {actions}
        </div>
        <CollapsibleContent>{children}</CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
