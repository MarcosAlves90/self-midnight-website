"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TabletopAccount, TabletopAccountDirectory } from "@/lib/tabletop-account-contract";

interface AccountPickerProps {
  load: (name: string, cursor?: string) => Promise<TabletopAccountDirectory>;
  selectedId?: string;
  disabled?: boolean;
  onSelect: (account: TabletopAccount) => void;
  onSearch: () => void;
  onEdit?: () => void;
}

export function TabletopAccountPicker({ load, selectedId, disabled, onSelect, onSearch, onEdit }: AccountPickerProps) {
  const input = useId();
  const [name, setName] = useState("");
  const [query, setQuery] = useState({ name: "" });
  const [directory, setDirectory] = useState<{
    load: typeof load; query: typeof query; page?: TabletopAccountDirectory; error?: string;
  }>();
  const [paging, setPaging] = useState<{ load: typeof load; query: typeof query; busy: boolean; error?: string }>();
  const current = directory?.load === load && directory.query === query ? directory : undefined;
  const currentPaging = paging?.load === load && paging.query === query ? paging : undefined;
  const page = current?.page;
  useEffect(() => {
    let active = true;
    load(query.name).then(
      (page) => { if (active) setDirectory({ load, query, page }); },
      (error: unknown) => {
        if (active) setDirectory({ load, query, error: error instanceof Error ? error.message : "Não foi possível buscar as contas." });
      },
    );
    return () => { active = false; };
  }, [load, query]);

  async function loadMore(cursor: string) {
    setPaging({ load, query, busy: true });
    try {
      const more = await load(query.name, cursor);
      setDirectory((state) => {
        if (state?.load !== load || state.query !== query || !state.page) return state;
        const distinct = new Map(state.page.accounts.map((entry) => [entry.userId, entry]));
        for (const entry of more.accounts) distinct.set(entry.userId, entry);
        return { load, query, page: { ...more, accounts: [...distinct.values()]
          .sort((a, b) => a.displayName.localeCompare(b.displayName, "pt-BR") || a.identifier.localeCompare(b.identifier)) } };
      });
      setPaging((state) => state?.load === load && state.query === query ? undefined : state);
    } catch (error) {
      setPaging((state) => state?.load === load && state.query === query ? {
        load, query, busy: false, error: error instanceof Error ? error.message : "Não foi possível buscar mais contas.",
      } : state);
    }
  }

  return (
    <div className="space-y-2">
      <form className="space-y-1.5" onSubmit={(event) => {
        event.preventDefault();
        if (disabled) return;
        setQuery({ name: name.trim() });
        onSearch();
      }}>
        <Label htmlFor={input}>Buscar pelo nome</Label>
        <div className="flex flex-wrap gap-2">
          <Input id={input} type="search" maxLength={80} autoComplete="off" value={name}
            onChange={(event) => { setName(event.target.value); onEdit?.(); }} disabled={disabled}
            className="min-h-11 min-w-28 flex-1" />
          <Button type="submit" variant="outline" className="min-h-11" disabled={disabled}>Buscar</Button>
        </div>
      </form>
      {current?.error ? <p role="alert" className="text-sm text-destructive">{current.error}</p> :
        !page ? <p role="status" className="text-sm text-muted-foreground">Carregando contas.</p> : (
          <div className="space-y-1.5">
            {page.accounts.length ? <ul aria-label="Contas do MidNight" className="max-h-36 space-y-1 overflow-auto">
              {page.accounts.map((entry) => (
                <li key={entry.userId}>
                  <Button type="button" variant={entry.userId === selectedId ? "secondary" : "ghost"}
                    aria-pressed={entry.userId === selectedId} disabled={disabled}
                    className="h-auto min-h-11 w-full flex-wrap justify-start gap-1 whitespace-normal break-all text-left"
                    onClick={() => onSelect(entry)}>{entry.displayName}
                    <span className="text-xs text-muted-foreground">· {entry.identifier}</span>
                  </Button>
                </li>
              ))}
            </ul> : <p className="text-sm text-muted-foreground">{page.nextCursor
              ? "Nenhuma conta nesta página. Continue buscando para ver mais."
              : "Nenhuma conta encontrada."}</p>}
            {page.nextCursor && <Button type="button" variant="outline" disabled={disabled || currentPaging?.busy}
              className="min-h-11" onClick={() => { void loadMore(page.nextCursor!); }}>Ver mais contas</Button>}
            {currentPaging?.error && <p role="alert" className="text-sm text-destructive">{currentPaging.error}</p>}
          </div>
        )}
    </div>
  );
}
