"use client";

import { Crosshair, Gamepad2, Layers3, Map, MousePointer2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import styles from "./encounter-tabletop.module.css";

const commands = [
  { key: "play", label: "Jogo", Icon: Gamepad2 },
  { key: "pieces", label: "Peças", Icon: Layers3 },
  { key: "tools", label: "Ferramentas", Icon: MousePointer2 },
  { key: "camera", label: "Câmera", Icon: Crosshair },
  { key: "scene", label: "Cena", Icon: Map },
] as const;

export type TabletopMobilePanel = typeof commands[number]["key"];

export function tabletopMobilePanelId(scope: string, panel: TabletopMobilePanel) {
  return scope + "-tabletop-mobile-" + panel;
}

/** One disclosure group; features and authorization stay with their existing owners. */
export function TabletopMobileCommandBar({ scope, active, toolLabel, disabled, onChange }: {
  scope: string;
  active: TabletopMobilePanel | null;
  toolLabel?: string;
  disabled?: Partial<Record<TabletopMobilePanel, boolean>>;
  onChange: (next: TabletopMobilePanel | null) => void;
}) {
  return <nav aria-label="Comandos da mesa" data-map-control="true" data-tabletop-zone="mobile-commands"
    className={styles.mobileCommandBar}>
    {commands.map(({ key, label, Icon }) => {
      const expanded = active === key;
      const tool = key === "tools" ? toolLabel : undefined;
      return <Button key={key} type="button" variant={expanded ? "secondary" : "ghost"}
        className={styles.mobileCommand}
        data-tabletop-mobile-command={key}
        aria-label={tool ? label + " · " + tool : label}
        aria-controls={tabletopMobilePanelId(scope, key)} aria-expanded={expanded}
        title={expanded ? "Fechar " + label : "Abrir " + label}
        disabled={disabled?.[key]}
        onClick={() => onChange(expanded ? null : key)}>
        <Icon aria-hidden="true" />
        <span>{tool ?? label}</span>
      </Button>;
    })}
  </nav>;
}
