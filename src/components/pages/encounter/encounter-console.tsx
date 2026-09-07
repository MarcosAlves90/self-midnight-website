"use client";

import { useState } from "react";
import { ArrowRight, Clock3, Play, RotateCcw, Swords } from "lucide-react";
import type { UserProfile } from "@/services/user-service";
import type {
  EncounterActionType,
  EncounterState,
} from "@/modules/encounter-state";
import type {
  CreateEncounterInput,
  EncounterDocument,
} from "@/services/repository/encounter-repo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getUserDisplayName, parseEncounterInitiative } from "./encounter-ui";

type SpendableAction = Extract<
  EncounterActionType,
  "standard" | "move" | "free"
>;

export interface EncounterConsoleProps {
  users: readonly UserProfile[];
  currentUserId: string;
  error?: string | null;
  isCreating?: boolean;
  onCreate: (input: CreateEncounterInput) => Promise<void>;
}

export interface EncounterTurnViewProps {
  encounter: EncounterState;
  currentUserId: string;
  isAdministrator: boolean;
  onAdvance: () => void;
  onDelay: () => void;
  onReset?: () => void;
  onSpendAction: (actionType: SpendableAction) => void;
}

function displayError(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Não foi possível atualizar o encontro.";
}

export function EncounterConsole({
  users,
  currentUserId,
  error,
  isCreating = false,
  onCreate,
}: EncounterConsoleProps) {
  const [title, setTitle] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [initiativeInputs, setInitiativeInputs] = useState<
    Record<string, string>
  >({});
  const [formError, setFormError] = useState<string | null>(null);

  const toggleUser = (userId: string) => {
    setSelectedUserIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
    setFormError(null);
  };

  const submit = async () => {
    try {
      if (!title.trim()) throw new Error("Informe um título para o encontro.");
      if (selectedUserIds.length === 0) {
        throw new Error("Selecione ao menos um participante.");
      }

      const userById = new Map(users.map((user) => [user.id, user]));
      const participants = selectedUserIds.map((userId) => {
        const user = userById.get(userId);
        if (!user)
          throw new Error("Um participante selecionado não existe mais.");
        const initiative = parseEncounterInitiative(
          initiativeInputs[userId] ?? "0",
        );
        if (initiative === null) {
          throw new Error(
            `Informe uma iniciativa inteira para ${getUserDisplayName(user)}.`,
          );
        }
        return {
          userId,
          label: getUserDisplayName(user),
          initiative,
        };
      });

      await onCreate({ title, participants });
      setTitle("");
      setSelectedUserIds([]);
      setInitiativeInputs({});
      setFormError(null);
    } catch (cause) {
      setFormError(displayError(cause));
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="encounter-setup-title">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-primary">
          <Swords className="size-5" aria-hidden="true" />
          <p className="text-xs font-mono uppercase tracking-[0.2em]">
            Controle administrativo
          </p>
        </div>
        <h1 id="encounter-setup-title" className="text-2xl font-semibold">
          Configurar e publicar encontro
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Apenas administradores podem criar a sessão. Depois de publicada, a
          ordem e os turnos aparecem em tempo real para os usuários escolhidos.
        </p>
      </div>

      {(error || formError) && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {formError ?? error}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados do encontro</CardTitle>
          <p className="text-sm text-muted-foreground">
            A iniciativa é informada pelo administrador nesta etapa; a rolagem
            automática será ligada ao motor em uma fatia posterior.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="encounter-title">Título</Label>
            <Input
              id="encounter-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setFormError(null);
              }}
              placeholder="Ex.: Invasão ao laboratório"
            />
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="font-medium">Participantes</h2>
              <p className="text-sm text-muted-foreground">
                Selecione as contas que receberão este encontro.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {users.map((user) => {
                const selected = selectedUserIds.includes(user.id);
                const initiativeId = `encounter-initiative-${user.id}`;
                const isCurrentAdmin = user.id === currentUserId;

                return (
                  <div
                    key={user.id}
                    className={`rounded-lg border p-4 transition-colors ${
                      selected
                        ? "border-primary/50 bg-primary/5"
                        : "border-border"
                    }`}
                  >
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleUser(user.id)}
                        className="mt-1 size-4 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {getUserDisplayName(user)}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {user.email ?? user.id}
                          {isCurrentAdmin ? " · administrador" : ""}
                        </span>
                      </span>
                    </label>

                    {selected && (
                      <div className="mt-4 space-y-2">
                        <Label htmlFor={initiativeId}>Iniciativa</Label>
                        <Input
                          id={initiativeId}
                          type="number"
                          step="1"
                          inputMode="numeric"
                          value={initiativeInputs[user.id] ?? "0"}
                          onChange={(event) =>
                            setInitiativeInputs((current) => ({
                              ...current,
                              [user.id]: event.target.value,
                            }))
                          }
                          aria-label={`Iniciativa de ${getUserDisplayName(user)}`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
        <div className="flex flex-col gap-3 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            Usuários fora da seleção não terão acesso ao encontro.
          </p>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={isCreating}
          >
            <Play className="size-4" aria-hidden="true" />
            {isCreating ? "Publicando…" : "Publicar encontro"}
          </Button>
        </div>
      </Card>
    </section>
  );
}

export function EncounterTurnView({
  encounter,
  currentUserId,
  isAdministrator,
  onAdvance,
  onDelay,
  onReset,
  onSpendAction,
}: EncounterTurnViewProps) {
  const activeParticipantId = encounter.activeParticipantId;
  const activeParticipant = activeParticipantId
    ? encounter.participants[activeParticipantId]
    : undefined;
  const activeBudget = activeParticipantId
    ? encounter.actionsByParticipant[activeParticipantId]
    : undefined;
  const canControlTurn =
    isAdministrator || activeParticipantId === currentUserId;
  const canDelay =
    canControlTurn &&
    activeBudget !== undefined &&
    activeBudget.standard === 1 &&
    activeBudget.move === 1 &&
    encounter.initiativeOrder.length > 1;

  return (
    <section className="space-y-6" aria-labelledby="encounter-turn-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <Swords className="size-5" aria-hidden="true" />
            <p className="text-xs font-mono uppercase tracking-[0.2em]">
              Encontro em andamento
            </p>
          </div>
          <h1 id="encounter-turn-title" className="text-2xl font-semibold">
            Rodada {encounter.round}
          </h1>
          <p className="text-sm text-muted-foreground">
            Turno de{" "}
            <span className="font-medium text-foreground">
              {activeParticipant?.label ?? "Participante"}
            </span>
          </p>
        </div>
        {onReset && (
          <Button type="button" variant="outline" onClick={onReset}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Configurar outro encontro
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ordem de iniciativa</CardTitle>
            <p className="text-sm text-muted-foreground">
              A ordem é mantida pelo `EncounterState` e atualizada em tempo
              real.
            </p>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2" aria-label="Ordem de iniciativa">
              {encounter.initiativeOrder.map((participantId, index) => {
                const participant = encounter.participants[participantId];
                const isActive = participantId === activeParticipantId;
                const delayed =
                  encounter.delayedTurnsByParticipant?.[participantId] !==
                  undefined;

                return (
                  <li
                    key={participantId}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-3 ${
                      isActive
                        ? "border-primary/50 bg-primary/5"
                        : "border-border"
                    }`}
                  >
                    <span className="w-6 text-center font-mono text-xs text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {participant?.label ?? participantId}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Iniciativa {participant?.initiative ?? "—"}
                        {delayed ? " · aguardando ação" : ""}
                      </span>
                    </span>
                    {isActive && (
                      <span className="rounded-full bg-primary/15 px-2 py-1 text-[10px] font-mono uppercase text-primary">
                        ativo
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ações do turno</CardTitle>
            <p className="text-sm text-muted-foreground">
              {canControlTurn
                ? "O motor controla o saldo do participante ativo."
                : "Aguarde o turno da sua conta."}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <ActionBalance
                label="Padrão"
                value={activeBudget?.standard ?? 0}
              />
              <ActionBalance
                label="Movimento"
                value={activeBudget?.move ?? 0}
              />
              <ActionBalance label="Livre" value={activeBudget?.free ?? 0} />
            </div>
            <div className="space-y-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start"
                disabled={
                  !canControlTurn || !activeBudget || activeBudget.standard < 1
                }
                onClick={() => onSpendAction("standard")}
              >
                Ação padrão
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start"
                disabled={
                  !canControlTurn || !activeBudget || activeBudget.move < 1
                }
                onClick={() => onSpendAction("move")}
              >
                Ação de movimento
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start"
                disabled={!canControlTurn || !activeBudget}
                onClick={() => onSpendAction("free")}
              >
                Ação livre
              </Button>
            </div>
            <div className="space-y-2 border-t pt-3">
              <Button
                type="button"
                variant="secondary"
                className="w-full justify-start"
                disabled={!canDelay}
                onClick={onDelay}
              >
                <Clock3 className="size-4" aria-hidden="true" />
                Adiar turno
              </Button>
              <Button
                type="button"
                className="w-full justify-start"
                disabled={!canControlTurn}
                onClick={onAdvance}
              >
                <ArrowRight className="size-4" aria-hidden="true" />
                Próximo turno
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function ActionBalance({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-muted/20 px-2 py-2">
      <span className="block text-[10px] uppercase text-muted-foreground">
        {label}
      </span>
      <span className="block pt-1 font-mono text-lg">{value}</span>
    </div>
  );
}

export type { SpendableAction };
