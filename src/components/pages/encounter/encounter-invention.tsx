"use client";

import { InventionRecipeDraft } from "./invention-recipe-draft";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { InventionMethod } from "@/modules/advantages/domain/invention-work-plan";
import type { InventionCommand } from "@/modules/encounter-session-state/application/invention-command";
import type {
  InventionOptions,
  InventionView,
} from "@/modules/encounter-session-state/application/invention-response";
import {
  requestEncounterInvention,
  type InventionResponse,
} from "./encounter-invention-client";

type Props = {
  encounterId: string;
  viewerId: string;
  canReview: boolean;
  active: boolean;
  started: boolean;
  round: number;
  version: number;
  participants: readonly { id: string; ownerId: string; label: string }[];
  request?: typeof requestEncounterInvention;
  presentDice?: (faces: readonly number[]) => void;
  drafting?: { level: number; methods: readonly InventionMethod[] };
  defaultOpen?: boolean;
};
const methodLabels: Record<InventionMethod, string> = {
  inventor: "Inventor",
  artifice: "Artífice",
  ritualista: "Ritualista",
};
const phaseLabels = {
  working: "Em andamento",
  "appears-designed": "Preparação concluída",
  ready: "Disponível para usar",
  failed: "Não funcionou",
  spent: "Uso registrado",
};
const controlStyle =
  "min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const optionKey = (recipe: InventionOptions["recipes"][number]) =>
  `${recipe.source}:${recipe.id}${recipe.modeId ? ":" + recipe.modeId : ""}`;

function ProjectCreation({
  options,
  props,
  actorId,
  busy,
  send,
}: {
  options: InventionOptions;
  props: Props;
  actorId: string;
  busy: boolean;
  send: (command: InventionCommand) => void;
}) {
  const id = useId();
  const [method, setMethod] = useState<InventionMethod>(
    options.methods[0] ?? "inventor",
  );
  const [key, setKey] = useState("");
  const [rush, setRush] = useState(false);
  const [clock, setClock] = useState("0");
  const [reduce, setReduce] = useState("0");
  const [attackBonuses, setAttackBonuses] = useState<Record<string, string>>(
    {},
  );
  const recipe = options.recipes.find((recipe) => optionKey(recipe) === key);
  const valid =
    recipe &&
    options.methods.includes(method) &&
    recipe.attackBonuses.every(({ effectId }) =>
      (attackBonuses[effectId] ?? "").trim(),
    );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recipe || !valid || busy) return;
    const common = {
      actorId,
      expectedVersion: props.version,
      method,
      powerId: recipe.id,
      source: recipe.source,
      ...(recipe.modeId === undefined ? {} : { modeId: recipe.modeId }),
      clock: rush ? props.round : Number(clock),
      approvedAttackBonuses: Object.fromEntries(
        recipe.attackBonuses.map(({ effectId }) => [
          effectId,
          Number(attackBonuses[effectId]),
        ]),
      ),
    };
    send(
      rush
        ? { ...common, action: "approve-rush" }
        : { ...common, action: "design", timeRankReduction: Number(reduce) },
    );
  }
  if (!options.methods.length)
    return (
      <p className="text-sm text-muted-foreground">
        A ficha não tem uma vantagem de criação.
      </p>
    );
  if (!options.recipes.length)
    return (
      <p className="text-sm text-muted-foreground">
        Não há uma configuração de poder disponível na ficha ou na biblioteca do
        mestre.
      </p>
    );
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={id + "-method"}>Vantagem</Label>
            <NativeSelect
              id={id + "-method"}
              className={controlStyle}
              value={method}
              onChange={(event) =>
                setMethod(event.target.value as InventionMethod)
              }
            >
              {options.methods.map((method) => (
                <option key={method} value={method}>
                  {methodLabels[method]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={id + "-recipe"}>Configuração de poder</Label>
            <NativeSelect
              id={id + "-recipe"}
              className={controlStyle}
              value={key}
              required
              onChange={(event) => {
                setKey(event.target.value);
                setAttackBonuses({});
              }}
            >
              <option value="">Selecione uma configuração</option>
              {options.recipes.map((item) => (
                <option value={optionKey(item)} key={optionKey(item)}>
                  {item.name} (
                  {item.source === "sheet" ? "ficha" : "biblioteca do mestre"}{item.modeId ? ", modo isolado" : ""})
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        {recipe?.attackBonuses.map(({ effectId, label }, index) => (
          <div key={effectId} className="grid gap-1.5">
            <Label htmlFor={`${id}-attack-${index}`}>
              Bônus de ataque: {label}
            </Label>
            <Input
              id={`${id}-attack-${index}`}
              type="number"
              min={-1000}
              max={1000}
              required
              value={attackBonuses[effectId] ?? ""}
              onChange={(event) =>
                setAttackBonuses((previous) => ({
                  ...previous,
                  [effectId]: event.target.value,
                }))
              }
            />
          </div>
        ))}
        {props.started && (
          <Label className="flex gap-2">
            <Checkbox
              checked={rush}
              onCheckedChange={(state) => setRush((state === true))}
            />
            Improvisar nesta cena (o jogador decide se gasta 1 Hero Point)
          </Label>
        )}
        {!rush && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={id + "-clock"}>
                Relógio de trabalho (segundos)
              </Label>
              <Input
                id={id + "-clock"}
                type="number"
                min={0}
                required
                value={clock}
                onChange={(event) => setClock(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={id + "-reduce"}>
                Graduações de redução do tempo
              </Label>
              <Input
                id={id + "-reduce"}
                type="number"
                min={0}
                max={40}
                required
                value={reduce}
                onChange={(event) => setReduce(event.target.value)}
              />
            </div>
          </div>
        )}
        <Button type="submit" size="sm" disabled={!valid}>
          {rush ? "Oferecer improvisação" : "Começar preparação"}
        </Button>
      </fieldset>
    </form>
  );
}

function ProjectControls({
  props,
  actorId,
  value,
  busy,
  send,
}: {
  props: Props;
  actorId: string;
  value: InventionView;
  busy: boolean;
  send: (command: InventionCommand) => void;
}) {
  const { project, ruling } = value;
  const id = useId();
  const minClock = ruling?.clockStart ?? 0;
  const [clock, setClock] = useState(
    String(value.stage === "recipe-draft" ? 0 : minClock + (project.phase === "working" ? project.work.amount : 0)),
  );
  const [mode, setMode] = useState<"routine" | "rolled">("rolled");
  const [reduction, setReduction] = useState("0");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [permanentMode, setPermanentMode] = useState<"normal" | "easy">("normal");
  const [draftBonuses, setDraftBonuses] = useState<Record<string, string>>({});
  const [draftRush, setDraftRush] = useState(false);
  const proposed = value.stage === "recipe-draft";
  const common = {
    actorId,
    expectedVersion: props.version,
    projectId: project.id,
  };
  const rounds = project.work.unit === "rounds";
  const isOwner = props.participants.some(
    (person) => person.id === actorId && person.ownerId === props.viewerId,
  );
  const canComplete = project.phase === "working" && value.stage === "active";
  const canPrepare = project.phase === "appears-designed";
  const runStep = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canComplete)
      send({
        ...common,
        action: "complete",
        rollMode: mode,
        clock: rounds ? props.round : Number(clock),
      });
    else if (canPrepare)
      send({
        ...common,
        action: "prepare-execution",
        clock: Number(clock),
        timeRankReduction: Number(reduction),
      });
  };
  return (
    <div className="min-w-0 space-y-3">
      <div className="space-y-1 rounded-md border p-3">
        <p className="break-words font-medium">{project.recipe.label}</p>
        <p className="text-sm text-muted-foreground">
          {methodLabels[project.method]} ·{" "}
          {project.recipe.auditedPowerPointCost} PP ·{" "}
          {value.purchased ? "Adquirido como dispositivo" : proposed ? "Aguardando revisão do GM" : phaseLabels[project.phase]}
        </p>
        {value.stage === "rush-offer" && (
          <p className="text-sm">
            A proposta de improvisação aguarda autorização do jogador.
          </p>
        )}
        {project.phase === "working" && !proposed && !value.purchased && (
          <p className="text-sm">
            Trabalho necessário: {project.work.amount.toLocaleString("pt-BR")}{" "}
            {rounds ? "rodadas" : "segundos"}.
          </p>
        )}
        {value.thisScene && (
          <p className="text-sm">
            Disponível nesta cena. O mestre adjudica o efeito; não há item
            permanente.
          </p>
        )}
        {props.canReview && ruling && !proposed && !value.purchased && (
          <p className="text-sm text-muted-foreground">
            CD {ruling.difficulty}
            {ruling.flaw ? " · falha de projeto secreta" : ""}
            {ruling.mayHaveMishap ? " · possível contratempo" : ""}
          </p>
        )}
      </div>
      {proposed && props.canReview && props.active && value.recipeAttackReview && (
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          const approvedAttackBonuses = Object.fromEntries(
            (value.recipeAttackReview ?? []).map(({ effectId }) => [effectId, Number(draftBonuses[effectId])]),
          );
          send({ ...common, action: "approve-recipe", clock: draftRush ? props.round : Number(clock),
            ...(draftRush ? { rush: true } : { timeRankReduction: Number(reduction) }), approvedAttackBonuses });
        }}>
          <div className="space-y-2 rounded-md border p-3 text-sm break-words">
            <p className="font-medium">Receita submetida</p>
            {!!value.recipeReview?.descriptors.length && <p>Descritores: {value.recipeReview.descriptors.join(", ")}</p>}
            {value.recipeReview?.effects.map((effect) => <div key={effect.id} className="space-y-0.5">
              <p>{effect.customName ? effect.customName + " · " : ""}{effect.label} · graduação {effect.rank}</p>
              <p className="text-muted-foreground">{effect.action} · {effect.range} · {effect.duration}</p>
              {effect.sub && <p>Opção: {effect.sub}</p>}
              {effect.attackProfileSkillId && <p>Perfil de ataque: {effect.attackProfileSkillId}</p>}
              {!!effect.descriptors.length && <p>Descritores do efeito: {effect.descriptors.join(", ")}</p>}
              {effect.description && <p>{effect.description}</p>}
            </div>)}
            {value.recipeReview?.modifiers.map((modifier) => <div key={modifier.id}>
              <p>{modifier.label} · graduação {modifier.rank} · {modifier.scope === null
                ? "todos os efeitos aplicáveis" : modifier.scope.join(", ")}</p>
              {modifier.description && <p>{modifier.description}</p>}
            </div>)}
          </div>
          {props.started && <Label className="flex gap-2">
            <Checkbox checked={draftRush} onCheckedChange={(value) => setDraftRush(value === true)} />
            Oferecer improvisação com consentimento do dono
          </Label>}
          {draftRush ? <p className="text-sm">Rodada {props.round} · {project.recipe.auditedPowerPointCost} rodadas · CD{" "}
            {15 + project.recipe.auditedPowerPointCost} · 1 Hero Point se o dono aceitar.</p> : <>
            <label className="grid gap-1">Relógio inicial do projeto (segundos)
              <Input type="number" min={0} required value={clock}
                onChange={(event) => setClock(event.target.value)} />
            </label>
            <label className="grid gap-1">Graduações de redução na preparação
              <Input type="number" min={0} max={40} required value={reduction}
                onChange={(event) => setReduction(event.target.value)} />
            </label>
          </>}
          {value.recipeAttackReview.map(({ effectId, label }) => <label key={effectId} className="grid gap-1">
            Bônus de ataque: {label}
            <Input type="number" min={-1000} max={1000} required value={draftBonuses[effectId] ?? ""}
              onChange={(event) => {
                const bonus = event.target.value;
                setDraftBonuses((old) => ({ ...old, [effectId]: bonus }));
              }} />
          </label>)}
          <Button type="submit" disabled={busy}>{draftRush ? "Oferecer improvisação" : "Aprovar receita e iniciar preparação"}</Button>
        </form>
      )}
      {value.purchased && <p role="status" className="text-sm">
        Dispositivo no Inventário por {value.purchased.points} PP. O registro temporário não concede outro uso.
      </p>}
      {props.canReview && props.active && value.canOfferPurchase && !value.purchased && (
        <div className="space-y-2">
          <label className="grid gap-1">Removível na aquisição permanente
            <NativeSelect className="w-full" value={permanentMode} onChange={(event) =>
              setPermanentMode(event.target.value === "easy" ? "easy" : "normal")}>
              <option value="normal">Removível</option>
              <option value="easy">Facilmente removível</option>
            </NativeSelect>
          </label>
          <Button type="button" variant="outline" disabled={busy}
            onClick={() => send({ ...common, action: "approve-permanent", mode: permanentMode })}>
            Propor aquisição permanente
          </Button>
        </div>
      )}
      {props.active && isOwner && value.purchaseOffer && value.sheetVersion && !value.purchased && (
        <div className="space-y-2 rounded-md border p-3 text-sm">
          <p>Aquisição permanente: {value.purchaseOffer.points} PP ({value.purchaseOffer.mode === "easy"
            ? "Facilmente removível" : "Removível"}), de {value.purchaseOffer.undiscountedPoints} PP antes da falha.
            Ao confirmar, o Inventário recebe o dispositivo e o uso temporário é encerrado.</p>
          <Button type="button" disabled={busy} onClick={() => {
            if (value.purchaseOffer && value.sheetVersion)
              send({ ...common, action: "purchase-permanent", expectedPoints: value.purchaseOffer.points,
                expectedSheetVersion: value.sheetVersion, expectedMode: value.purchaseOffer.mode });
          }}>Adquirir por {value.purchaseOffer.points} PP</Button>
        </div>
      )}
      {props.active && isOwner && value.canAcceptRush && (
        <Button
          size="sm"
          type="button"
          disabled={busy}
          onClick={() => send({ ...common, action: "accept-rush",
            ...(value.draftRushRevision === undefined ? {} : { expectedOfferRevision: value.draftRushRevision }) })}
        >
          Improvisar por 1 Hero Point
        </Button>
      )}
      {props.active && isOwner && value.canAcceptRush && value.draftRushRevision !== undefined && (
        <Button type="button" variant="outline" size="sm" disabled={busy}
          onClick={() => send({ ...common, action: "decline-rush", expectedOfferRevision: value.draftRushRevision })}>
          Recusar improvisação sem gastar
        </Button>
      )}
      {props.active && isOwner && value.canAcceptRenew && (
        <Button
          size="sm"
          type="button"
          disabled={busy}
          onClick={() => send({ ...common, action: "accept-renew" })}
        >
          Reutilizar por 1 Hero Point
        </Button>
      )}
      {!value.purchased && props.canReview && props.active && (canComplete || canPrepare) && (
        <form onSubmit={runStep} className="space-y-3">
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            {!rounds && (
              <div className="grid gap-1.5">
                <Label htmlFor={id + "-work"}>
                  Relógio de trabalho confirmado (segundos)
                </Label>
                <Input
                  id={id + "-work"}
                  type="number"
                  required
                  min={minClock}
                  value={clock}
                  onChange={(event) => setClock(event.target.value)}
                />
              </div>
            )}
            {rounds && (
              <p className="text-sm text-muted-foreground">
                Observando a rodada {props.round} do encontro.
              </p>
            )}
            {canPrepare && (
              <div className="grid gap-1.5">
                <Label htmlFor={id + "-reduce"}>
                  Graduações de redução do tempo
                </Label>
                <Input
                  id={id + "-reduce"}
                  type="number"
                  min={0}
                  max={40}
                  required
                  value={reduction}
                  onChange={(event) => setReduction(event.target.value)}
                />
              </div>
            )}
            {canComplete && !rounds && (
              <div className="grid gap-1.5">
                <Label htmlFor={id + "-mode"}>Tipo de teste</Label>
                <NativeSelect
                  id={id + "-mode"}
                  className={controlStyle}
                  value={mode}
                  onChange={(event) =>
                    setMode(
                      event.target.value === "routine" ? "routine" : "rolled",
                    )
                  }
                >
                  <option value="rolled">Teste rolado</option>
                  <option value="routine">Rotina (situação sem pressão)</option>
                </NativeSelect>
              </div>
            )}
            <Button
              size="sm"
              type="submit"
              disabled={rounds && props.round < minClock + project.work.amount}
            >
              {canPrepare ? "Iniciar próxima etapa" : "Concluir etapa e testar"}
            </Button>
          </fieldset>
        </form>
      )}
      {props.canReview && (
        <div className="flex flex-wrap gap-2">
          {!value.purchased && props.active && project.phase === "ready" && (
            <Button
              size="sm"
              type="button"
              disabled={busy}
              onClick={() => send({ ...common, action: "use" })}
            >
              Usar nesta cena
            </Button>
          )}
          {!value.purchased && props.active &&
            project.phase === "spent" &&
            project.method !== "ritualista" &&
            !value.thisScene &&
            !value.canAcceptRenew && (
              <Button
                size="sm"
                type="button"
                disabled={busy}
                onClick={() => send({ ...common, action: "approve-renew" })}
              >
                Oferecer novo uso
              </Button>
            )}
          <Button
            size="sm"
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (!confirmDiscard) {
                setConfirmDiscard(true);
                return;
              }
              send({ ...common, action: "discard" });
            }}
          >
            {confirmDiscard ? "Confirmar descarte" : "Descartar projeto"}
          </Button>
          {confirmDiscard && (
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => setConfirmDiscard(false)}
            >
              Cancelar descarte
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function ForActor({ props, actorId }: { props: Props; actorId: string }) {
  const { canReview, encounterId, presentDice, request = requestEncounterInvention } = props;
  const [state, setState] = useState<InventionResponse | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const sequence = useRef({ count: 0, locked: false });
  const perform = useCallback(
    async (command?: InventionCommand) => {
      const seq = sequence.current;
      if (seq.locked) return;
      const count = ++seq.count;
      seq.locked = true;
      setError("");
      setBusy(true);
      try {
        let next = await request(
          encounterId,
          command ?? { actorId, includeOptions: canReview },
        );
        if (count === seq.count && canReview && command?.action === "discard")
          next = await request(encounterId, { actorId, includeOptions: true });
        if (count === seq.count) {
          if (command?.action === "complete" && typeof next.presentationD20 === "number") presentDice?.([next.presentationD20]);
          setState(next);
        }
      } catch (error) {
        if (count === seq.count)
          setError(
            error instanceof Error
              ? error.message
              : "Não foi possível consultar o projeto.",
          );
      } finally {
        if (count === seq.count) {
          setBusy(false);
          seq.locked = false;
        }
      }
    },
    [actorId, canReview, encounterId, presentDice, request],
  );
  useEffect(() => {
    const seq = sequence.current;
    void perform();
    return () => {
      seq.count++;
      seq.locked = false;
    };
  }, [perform]);
  const active = state?.invention;
  return (
    <div className="mt-3 space-y-3" aria-busy={busy}>
      {error && (
        <p role="alert" className="break-words text-sm text-destructive">
          {error}
        </p>
      )}
      {busy && !state && (
        <p role="status" className="text-sm">
          Consultando projetos…
        </p>
      )}
      {active && (
        <ProjectControls
          key={`${active.project.id}:${active.stage}:${active.project.phase}:${active.project.step}`}
          props={props}
          actorId={actorId}
          value={active}
          busy={busy}
          send={(command) => void perform(command)}
        />
      )}
      {!active && state?.options && props.canReview && props.active && (
        <ProjectCreation
          options={state.options}
          props={props}
          actorId={actorId}
          busy={busy}
          send={(command) => void perform(command)}
        />
      )}
      {state && !active && props.active && !!props.drafting?.methods.length &&
        props.participants.some(({ id, ownerId }) => id === actorId && ownerId === props.viewerId) && (
          <InventionRecipeDraft actorId={actorId} version={props.version} level={props.drafting.level}
            methods={props.drafting.methods} busy={busy} send={(command) => void perform(command)} />
        )}
      {state && !active && !props.canReview && (
        <p className="text-sm text-muted-foreground">
          Nenhum projeto disponível para esta ficha.
        </p>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={busy}
        onClick={() => void perform()}
      >
        Atualizar projeto
      </Button>
    </div>
  );
}

export function EncounterInvention(props: Props) {
  const id = useId();
  const [open, setOpen] = useState(props.defaultOpen ?? false);
  const [chosen, setChosen] = useState("");
  const listed = props.participants.filter(
    (person) => props.canReview || person.ownerId === props.viewerId,
  );
  const actorId = listed.find(({ id }) => id === chosen)?.id ?? listed[0]?.id;
  if (!actorId) return null;
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 rounded-lg border bg-card p-3 sm:p-4"
    >
      <Button
        id={id}
        type="button"
        variant="ghost"
        className="justify-start px-0 text-base"
        aria-expanded={open}
        aria-controls={id + "-panel"}
        onClick={() => setOpen((old) => !old)}
      >
        Invenções e rituais
      </Button>
      <div id={id + "-panel"} hidden={!open}>
        {open && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor={id + "-actor"}>Personagem do projeto</Label>
              <NativeSelect
                id={id + "-actor"}
                className={controlStyle}
                value={actorId}
                onChange={(event) => setChosen(event.target.value)}
              >
                {listed.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <ForActor key={actorId} props={props} actorId={actorId} />
          </>
        )}
      </div>
    </section>
  );
}
