"use client";

import Link from "next/link";
import { ownedEntityHref } from "@/lib/construct-companion-navigation";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCharacter } from "@/contexts/CharacterContext";
import type { CharacterDocument } from "@/lib/types/character";
import {
  changeLinkedCompanion,
  validateLinkedCompanion,
  type LinkedCompanionValidation,
} from "@/lib/linked-companion-sheets";
import {
  getCompanionPowerPointBudget,
  type AdvantageInstance,
} from "@/modules/advantages";
import { LazyCharacterRepository } from "@/services/repository/lazy-character-repo";

type Props = {
  advantages: AdvantageInstance[];
  ownerPowerPoints?: number;
  isEditMode: boolean;
  onAdvantagesChange: (
    update: (current: AdvantageInstance[]) => AdvantageInstance[],
  ) => void;
};

function message(result: LinkedCompanionValidation): string {
  switch (result.status) {
    case "valid":
    case "over-budget":
      return `${result.spent} / ${result.ceiling} PP gastos${result.status === "over-budget" ? " (acima do limite)" : ""}.`;
    case "invalid-owner":
      return "Somente o dono da ficha pode gerenciar este vínculo.";
    case "invalid-advantage":
      return "A graduação ou a referência da vantagem é inválida.";
    case "self-link":
      return "A ficha principal não pode ser seu próprio companheiro.";
    case "stale-link":
      return "A ficha vinculada não está mais disponível nesta conta.";
    case "duplicate-link":
      return "Esta ficha já está vinculada a outra vantagem de companheiro.";
    case "unavailable-budget":
      return "Não foi possível calcular o orçamento desta ficha.";
    case "minion-has-minion":
      return "Um Capanga não pode ter a vantagem Capanga.";
  }
}

function LinkRow({
  advantage,
  choices,
  loading,
  loadError,
  isEditMode,
  validate,
  readSheet,
  onLink,
  viewerId,
}: {
  viewerId: string;
  advantage: AdvantageInstance;
  choices: CharacterDocument[];
  loading: boolean;
  loadError: boolean;
  isEditMode: boolean;
  validate: (
    id: string,
    target: CharacterDocument | null,
  ) => LinkedCompanionValidation;
  readSheet: (id: string) => Promise<CharacterDocument | null>;
  onLink: (id: string | null, target: CharacterDocument | null) => void;
}) {
  const [selection, setSelection] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [actionError, setActionError] = useState("");
  const active = useRef(false);
  const latest = useRef({ validate, onLink });
  useEffect(() => {
    latest.current = { validate, onLink };
  }, [validate, onLink]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const savedId =
    typeof advantage.companionCharacterId === "string"
      ? advantage.companionCharacterId
      : "";
  const selectedId = selection ?? savedId;
  const saved = !loading && !loadError ? choices.find(({ id }) => id === savedId) : undefined;
  const savedHref = ownedEntityHref(viewerId, savedId, saved);
  const savedResult =
    savedId && !loading && !loadError ? validate(savedId, saved ?? null) : null;
  const result =
    selectedId && !loading && !loadError
      ? validate(
          selectedId,
          choices.find(({ id }) => id === selectedId) ?? null,
        )
      : null;
  const budget = getCompanionPowerPointBudget(
    advantage.advantageId,
    advantage.ranks,
  );
  const name = advantage.advantageId === "capanga" ? "Capanga" : "Sidekick";
  const sheetName = (sheet: CharacterDocument) =>
    sheet.identity.heroName || sheet.identity.name || sheet.id;

  async function link() {
    if (result?.status !== "valid" || checking || selectedId === savedId)
      return;
    setChecking(true);
    setActionError("");
    try {
      const target = await readSheet(selectedId);
      if (!active.current) return;
      const current = latest.current.validate(selectedId, target);
      if (current.status !== "valid") {
        setActionError(message(current));
        return;
      }
      latest.current.onLink(selectedId, target);
      setSelection(null);
    } catch {
      if (active.current)
        setActionError("Não foi possível verificar a ficha agora.");
    } finally {
      if (active.current) setChecking(false);
    }
  }

  return (
    <article className="space-y-2 rounded-md border p-3">
      <h4 className="font-medium">{name}</h4>
      <p className="text-sm text-muted-foreground">
        {budget && Number.isSafeInteger(budget.powerPoints)
          ? `${budget.pointsPerRank} PP por graduação · ${budget.powerPoints} PP pela vantagem.`
          : "Graduação inválida."}
        {advantage.advantageId === "sidekick" &&
          " O total também deve ser menor que o da ficha principal."}
      </p>
      {(savedId || advantage.companionCharacterId !== undefined) && (
        <p className="text-sm" aria-live="polite">
          Vínculo: {saved ? sheetName(saved) : "ficha não disponível"}.{" "}
          {savedResult && message(savedResult)}
        </p>
      )}
      {savedHref && saved && <Link className="inline-flex min-h-10 items-center text-sm underline"
        href={savedHref}>Abrir ficha de {sheetName(saved)}</Link>}
      {isEditMode && (
        <>
          <label className="block text-sm">
            Escolher ficha de {name}
            <NativeSelect
              value={selectedId}
              disabled={loading || loadError || checking}
              onChange={(event) => {
                setSelection(event.target.value);
                setActionError("");
              }}
              className="mt-1 block w-full rounded-md border bg-background p-2"
            >
              <option value="">Selecione uma ficha da sua conta</option>
              {selectedId && !choices.some(({ id }) => id === selectedId) && (
                <option disabled value={selectedId}>
                  Ficha não disponível
                </option>
              )}
              {choices.map((sheet) => (
                <option key={sheet.id} value={sheet.id}>
                  {sheetName(sheet)}
                </option>
              ))}
            </NativeSelect>
          </label>
          {result && selectedId !== savedId && (
            <p className="text-sm" role="status">
              {message(result)}
            </p>
          )}
          {actionError && (
            <p className="text-sm" role="alert">
              {actionError}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={
                checking || result?.status !== "valid" || selectedId === savedId
              }
              onClick={() => void link()}
            >
              Vincular ficha
            </Button>
            {advantage.companionCharacterId !== undefined && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={checking}
                onClick={() => {
                  onLink(null, null);
                  setSelection(null);
                  setActionError("");
                }}
              >
                Desvincular ficha
              </Button>
            )}
          </div>
        </>
      )}
    </article>
  );
}

function OwnedCompanionBudgetPanel({
  owner,
  ...props
}: Props & { owner: CharacterDocument }) {
  const { advantages, ownerPowerPoints, isEditMode, onAdvantagesChange } =
    props;
  const repo = useMemo(
    () => new LazyCharacterRepository(owner.userId),
    [owner.userId],
  );
  const [sheets, setSheets] = useState<CharacterDocument[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(
    () =>
      repo.onCharactersChange(
        (characters) => {
          setSheets(characters);
          setLoadError(false);
        },
        () => { setSheets(null); setLoadError(true); },
      ),
    [repo],
  );

  const choices = useMemo(
    () =>
      (sheets ?? []).filter(
        (sheet) => sheet.userId === owner.userId && sheet.id !== owner.id,
      ),
    [sheets, owner.id, owner.userId],
  );
  const eligible = advantages.filter(
    (entry) =>
      entry.advantageId === "capanga" || entry.advantageId === "sidekick",
  );

  return (
    <section id="fichas-companheiras" aria-label="Fichas companheiras" className="space-y-3">
      <h3 className="font-semibold">Fichas companheiras</h3>
      <p className="text-sm text-muted-foreground">
        O vínculo só valida o orçamento de PP. Não altera a ficha companheira
        nem a coloca em um encontro.
      </p>
      {loadError ? (
        <p role="alert">Não foi possível carregar as fichas desta conta.</p>
      ) : (
        !sheets && <p role="status">Carregando fichas…</p>
      )}
      {eligible.map((advantage) => {
        const validate = (
          targetId: string,
          target: CharacterDocument | null,
          current = advantages,
        ) =>
          validateLinkedCompanion({
            owner,
            accountUserId: owner.userId,
            ownerPowerPoints,
            advantages: current,
            advantageId: advantage.id,
            targetId,
            target,
          });
        return (
          <LinkRow
            key={advantage.id}
            advantage={advantage}
            choices={choices}
            viewerId={owner.userId}
            loading={!sheets}
            loadError={loadError}
            isEditMode={isEditMode}
            validate={validate}
            readSheet={(id) => repo.getCharacter(id)}
            onLink={(targetId, target) =>
              onAdvantagesChange((current) =>
                targetId === null ||
                validate(targetId, target, current).status === "valid"
                  ? changeLinkedCompanion(current, advantage.id, targetId)
                  : current,
              )
            }
          />
        );
      })}
    </section>
  );
}

export function CompanionBudgetPanel(props: Props) {
  const { user } = useAuth();
  const { selectedCharacter: owner } = useCharacter();
  if (!owner || owner.userId !== user?.uid) return null;
  return (
    <OwnedCompanionBudgetPanel
      key={`${owner.userId}/${owner.id}`}
      owner={owner}
      {...props}
    />
  );
}
