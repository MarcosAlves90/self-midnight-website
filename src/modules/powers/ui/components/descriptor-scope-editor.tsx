"use client";

import { useId, useState } from "react";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { descriptorIdentity } from "../../domain/effect-descriptors";

export function DescriptorScopeEditor({ label, values, onChange, suggestions = [] }: {
  label: string; values: readonly string[]; onChange: (values: string[]) => void;
  suggestions?: readonly string[];
}) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number>();
  const value = draft.trim();
  const duplicate = value !== "" && values.some((entry, index) =>
    index !== editing && descriptorIdentity(entry) === descriptorIdentity(value));
  const reset = () => { setDraft(""); setEditing(undefined); };
  const commit = () => {
    if (!value || duplicate) return;
    onChange(editing === undefined ? [...values, value] : values.map((entry, index) => index === editing ? value : entry));
    reset();
  };
  const available = suggestions.filter((entry) =>
    !values.some((selected) => descriptorIdentity(selected) === descriptorIdentity(entry)));
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      {values.length > 0 && <ul className="flex flex-wrap gap-2">
        {values.map((entry, index) => <li key={index} className="flex min-w-0 max-w-full items-center gap-1 rounded-md border px-2">
          <span className="min-w-0 break-words text-sm">{entry}</span>
          <Button type="button" variant="ghost" size="toolbar-icon" aria-label={`Editar ${entry}`}
            onClick={() => { setEditing(index); setDraft(entry); document.getElementById(id)?.focus(); }}>
            <Pencil aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="toolbar-icon" aria-label={`Remover ${entry}`}
            onClick={() => { onChange(values.filter((_, i) => i !== index)); reset(); }}>
            <X aria-hidden="true" />
          </Button>
        </li>)}
      </ul>}
      <Label htmlFor={id} className="sr-only">{`Novo texto: ${label}`}</Label>
      <div className="flex flex-wrap gap-2">
        <Input id={id} value={draft} className="min-w-32 flex-1 text-base sm:text-sm" maxLength={80}
          placeholder="Ex.: Magia"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } }} />
        <Button type="button" size="toolbar" variant="outline" disabled={!value || duplicate} onClick={commit}>
          {editing === undefined ? "Adicionar" : "Salvar alteração"}
        </Button>
        {editing !== undefined && <Button type="button" size="toolbar" variant="ghost" onClick={reset}>Cancelar</Button>}
      </div>
      {duplicate && <p role="status" className="text-sm text-muted-foreground">Esse descritor já está nesta lista.</p>}
      {available.length > 0 && editing === undefined && <div className="flex flex-wrap gap-1.5">
        {available.map((entry, index) => <Button key={index} type="button" variant="outline" size="toolbar"
          onClick={() => { onChange([...values, entry]); reset(); }}>{entry}</Button>)}
      </div>}
    </fieldset>
  );
}

export function EffectDescriptorEditor({ inheritedDescriptors, values, onChange }: {
  inheritedDescriptors: readonly string[]; values: readonly string[]; onChange: (values: string[]) => void;
}) {
  return (
    <section className="space-y-2 rounded-md border p-3" aria-label="Escopo dos descritores">
      <p className="break-words text-sm text-muted-foreground">
        <span className="font-medium text-foreground">Herdados:</span>{" "}
        {inheritedDescriptors.length ? inheritedDescriptors.join(", ") : "Nenhum"}
      </p>
      <DescriptorScopeEditor label="Descritores do efeito" values={values} onChange={onChange} />
    </section>
  );
}
