"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";

export interface BreadcrumbItem {
  label: string;
  href: string;
  isCurrentPage: boolean;
}

export interface BreadcrumbConfig {
  excludeSegments?: string[];
  customLabels?: Record<string, string>;
  showHome?: boolean;
  dynamicRouteHandler?: (
    segment: string,
    index: number,
    segments: string[],
  ) => string | null;
}

// Mapeamento padrão de rotas para títulos legíveis
const defaultRouteLabels: Record<string, string> = {
  dashboard: "Visão geral",
  personagem: "Personagem",
  individual: "Identidade",
  caracteristicas: "Características",
  status: "Status",
  skills: "Perícias",
  inventario: "Inventário",
  anotacoes: "Anotações",
  loja: "Loja",
  encontro: "Encontros",
  galeria: "Galeria",
  conta: "Conta",
  "deep-web": "Deep Web",
  "taverna-animada": "Taverna Animada",
  "barco-musiquinho": "Barco do Musiquinho",
  documentacao: "Documentação",
  introduction: "Introdução",
  "get-started": "Começar",
  tutorials: "Tutoriais",
  changelog: "Changelog",
  wiki: "Wiki",
  general: "Geral",
  team: "Equipe",
  billing: "Cobrança",
  limits: "Limites",
};

// Função para detectar se um segmento é um ID dinâmico
function isDynamicSegment(segment: string): boolean {
  // Detecta UUIDs, números, ou segmentos que parecem IDs
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const numericRegex = /^\d+$/;
  const hashRegex = /^[a-f0-9]{6,}$/i;

  return (
    uuidRegex.test(segment) ||
    numericRegex.test(segment) ||
    hashRegex.test(segment)
  );
}

// Função para obter o título legível de um segmento de rota
function getRouteLabel(
  segment: string,
  index: number,
  segments: string[],
  config?: BreadcrumbConfig,
): string {
  const routeLabels = { ...defaultRouteLabels, ...config?.customLabels };

  // Se há um handler customizado para rotas dinâmicas, usa ele primeiro
  if (config?.dynamicRouteHandler) {
    const customLabel = config.dynamicRouteHandler(segment, index, segments);
    if (customLabel) return customLabel;
  }

  // Se o segmento parece ser um ID dinâmico, trata de forma especial
  if (isDynamicSegment(segment)) {
    const previousSegment = segments[index - 1];
    if (previousSegment) {
      const baseLabel =
        routeLabels[previousSegment] ||
        previousSegment.charAt(0).toUpperCase() + previousSegment.slice(1);
      return `${baseLabel} #${segment.slice(0, 8)}`;
    }
    return `ID: ${segment.slice(0, 8)}`;
  }

  return (
    routeLabels[segment] || segment.charAt(0).toUpperCase() + segment.slice(1)
  );
}

const CHARACTER_DETAIL_PAGES = new Set(["individual", "status", "inventario"]);

export function buildBreadcrumb(
  pathname: string,
  config?: BreadcrumbConfig,
): BreadcrumbItem[] {
  const segments = pathname.split("/").filter(Boolean);
  const isCharacterDetail =
    segments.length === 4 &&
    segments[0] === "dashboard" &&
    segments[1] === "personagem" &&
    CHARACTER_DETAIL_PAGES.has(segments[2]);
  const visibleSegments = isCharacterDetail ? segments.slice(0, 3) : segments;

  const items: BreadcrumbItem[] = config?.showHome
    ? [{ label: "Início", href: "/", isCurrentPage: false }]
    : [];
  let currentPath = "";

  for (const [index, segment] of visibleSegments.entries()) {
    currentPath += "/" + segment;
    if (config?.excludeSegments?.includes(segment)) continue;
    items.push({
      label: getRouteLabel(segment, index, visibleSegments, config),
      href: isCharacterDetail && index === 2 ? pathname : currentPath,
      isCurrentPage: false,
    });
  }
  const current = items.at(-1);
  if (current) current.isCurrentPage = true;
  return items;
}

export function useBreadcrumb(config?: BreadcrumbConfig): BreadcrumbItem[] {
  const pathname = usePathname();
  return useMemo(() => buildBreadcrumb(pathname, config), [pathname, config]);
}
