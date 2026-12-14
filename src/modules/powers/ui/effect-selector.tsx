"use client";

import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { EFFECTS } from "@/lib/powers";
import type { Effect, EffectCategory } from "./types";

export type EffectPickerFocusScopeChange = (scope: symbol, active: boolean) => void;

interface EffectSelectorProps {
  onSelect: (effect: Effect) => void;
  onClose: () => void;
  excludeIds?: string[];
  onFocusScopeChange?: EffectPickerFocusScopeChange;
}

const categories: Record<EffectCategory, string> = {
  ataque: "Ataque",
  controle: "Controle",
  defesa: "Defesa",
  movimento: "Movimento",
  sensorial: "Sensorial",
  geral: "Geral",
};

function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

const catalog = EFFECTS.map((effect) => ({
  effect,
  haystack: normalizeSearch(`${effect.name} ${effect.description}`),
}));

export function EffectSelector({
  onSelect,
  onClose,
  excludeIds,
  onFocusScopeChange,
}: EffectSelectorProps) {
  const focusScope = useRef<symbol | undefined>(undefined);
  const returnFocus = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const categoryId = useId();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const query = normalizeSearch(useDeferredValue(search));
  const results = useMemo(() => {
    const excluded = new Set(excludeIds);
    return catalog.filter(
      ({ effect, haystack }) =>
        !excluded.has(effect.id) &&
        (!category || category === effect.category) &&
        haystack.includes(query),
    );
  }, [category, excludeIds, query]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const active = document.activeElement;
          returnFocus.current = active instanceof HTMLElement ? active : null;
          if (onFocusScopeChange) {
            focusScope.current = Symbol("effect-picker-focus-scope");
            onFocusScopeChange(focusScope.current, true);
          }
          closeButton.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (returnFocus.current?.isConnected) {
            event.preventDefault();
            returnFocus.current.focus();
          }
          const closed = focusScope.current;
          focusScope.current = undefined;
          // Radix removes the closing picker from its focus-scope stack
          // after dispatching this event, before the microtask can run.
          if (closed) queueMicrotask(() => onFocusScopeChange?.(closed, false));
        }}
        className="flex h-[100dvh] max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[min(82dvh,46rem)] sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:rounded-xl"
      >
        <DialogHeader className="flex-row items-start justify-between border-b p-3 text-left sm:p-4">
          <div className="min-w-0 space-y-1.5">
            <DialogTitle>Catálogo de efeitos</DialogTitle>
            <DialogDescription>
              Escolha um efeito para este arranjo.
            </DialogDescription>
          </div>
          <Button
            ref={closeButton}
            type="button"
            aria-label="Fechar catálogo"
            size="toolbar-icon"
            variant="ghost"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </DialogHeader>
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,.65fr)] gap-2 border-b bg-muted/20 px-3 py-2 sm:gap-4 sm:px-4">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={searchId}>Buscar efeitos</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
              />
              <Input
                id={searchId}
                type="search"
                placeholder="Ex.: Dano"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="h-11 pl-9 text-base sm:text-sm"
              />
            </div>
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={categoryId}>Categoria</Label>
            <NativeSelect
              id={categoryId}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-11 w-full min-w-0 text-base sm:text-sm"
            >
              <option value="">Todas</option>
              {Object.entries(categories).map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {results.length}{" "}
              {results.length === 1
                ? "efeito encontrado"
                : "efeitos encontrados"}
            </p>
            {(search || category) && (
              <Button
                type="button"
                variant="ghost"
                size="toolbar"
                onClick={() => {
                  setSearch("");
                  setCategory("");
                }}
              >
                Limpar filtros
              </Button>
            )}
          </div>
          {results.length === 0 ? (
            <Empty className="border p-6">
              <EmptyHeader>
                <EmptyTitle>Nenhum efeito encontrado</EmptyTitle>
                <EmptyDescription>
                  Tente outro termo ou categoria.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
              {results.map(({ effect }) => (
                <li key={effect.id} className="min-w-0">
                  <Card className="h-full gap-3 py-3">
                    <CardHeader className="gap-1 px-3">
                      <CardTitle className="text-sm leading-snug">
                        {effect.name}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {categories[effect.category]} · {effect.baseCost}{" "}
                        PP/graduação
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex grow flex-col items-start gap-3 px-3">
                      <p className="text-sm text-muted-foreground">
                        {effect.description}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="toolbar"
                        aria-label={`Adicionar ${effect.name}`}
                        onClick={() => onSelect(effect)}
                        className="mt-auto"
                      >
                        <Plus aria-hidden="true" /> Adicionar
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
