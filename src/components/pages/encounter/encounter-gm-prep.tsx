"use client";

import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EncounterEnvironmentalHazards } from "./encounter-environmental-hazards";
import type {
  EncounterPrep,
  NpcTemplate,
  ObstacleKind,
  PrepObstacle,
  ThreatRole,
} from "@/modules/gm-prep/prep";

const ROLE_LABEL: Record<ThreatRole, string> = {
  villain: "Vilão",
  minion: "Lacaio (minion)",
  animal: "Animal",
};
const OBSTACLE_LABEL: Record<ObstacleKind, string> = {
  challenge: "Desafio",
  hazard: "Perigo",
};
const emptyObstacle = {
  label: "",
  check: "",
  difficulty: "",
  trigger: "",
  effect: "",
  kind: "hazard" as ObstacleKind,
};
interface View {
  campaigns: { id: string; name: string }[];
  prep: EncounterPrep | null;
  sheets: { id: string; label: string }[];
  templates: NpcTemplate[];
  participants: { id: string; label: string; sheetId: string }[];
  canLink: boolean;
}

export function EncounterGmPrep({
  encounterId,
  getToken,
}: Readonly<{
  encounterId: string;
  getToken: () => Promise<string>;
}>) {
  const [view, setView] = useState<View>();
  const [campaignId, setCampaignId] = useState("");
  const [sheetId, setSheetId] = useState("");
  const [participantId, setParticipantId] = useState("");
  const [role, setRole] = useState<ThreatRole>("villain");
  const [animalMinion, setAnimalMinion] = useState(false);
  const [estimatedPowerLevel, setEstimatedPowerLevel] = useState("");
  const [context, setContext] = useState("");
  const [obstacle, setObstacle] = useState(emptyObstacle);
  const pendingId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = "w-full rounded border border-slate-600 bg-slate-950 px-2 py-1";
  const endpoint = `/api/encounters/${encodeURIComponent(encounterId)}/gm-prep`;
  const activeCampaign = campaignId || view?.prep?.campaignId || "";
  const template = view?.templates.find((item) => item.sheetId === sheetId);
  const options =
    view?.participants.filter((item) => item.sheetId === sheetId) ?? [];

  async function request(id: string, command?: unknown) {
    const response = await fetch(
      id ? `${endpoint}?campaignId=${encodeURIComponent(id)}` : endpoint,
      {
        method: command ? "POST" : "GET",
        headers: {
          Authorization: `Bearer ${await getToken()}`,
          ...(command ? { "Content-Type": "application/json" } : {}),
        },
        ...(command ? { body: JSON.stringify(command) } : {}),
      },
    );
    const body = await response.json();
    if (!response.ok)
      throw new Error(
        body.message ?? "Não foi possível consultar a preparação.",
      );
    return body;
  }
  async function refresh(id: string, command?: unknown): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      if (command) await request(id, command);
      setView((await request(id)) as View);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na preparação.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function selectSheet(id: string) {
    setSheetId(id);
    setParticipantId("");
    const selected = view?.templates.find((item) => item.sheetId === id);
    setRole(selected?.role ?? "villain");
    setAnimalMinion(selected?.animalMinion ?? false);
    setContext(selected?.context ?? "");
    setEstimatedPowerLevel(selected?.estimatedPowerLevel?.toString() ?? "");
  }

  async function saveObstacle() {
    const id = (pendingId.current ??= globalThis.crypto.randomUUID());
    if (
      await refresh(activeCampaign, {
        action: "save-obstacle",
        campaignId: activeCampaign,
        obstacle: { ...obstacle, id, difficulty: Number(obstacle.difficulty) },
      })
    ) {
      pendingId.current = null;
      setObstacle(emptyObstacle);
    }
  }

  function editObstacle(item: PrepObstacle) {
    pendingId.current = item.id;
    setObstacle({
      label: item.label,
      check: item.check,
      difficulty: String(item.difficulty),
      trigger: item.trigger,
      effect: item.effect,
      kind: item.kind,
    });
  }

  return (
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer font-medium">
        Preparação do GM · ameaças e obstáculos
      </summary>
      <div className="mt-2 space-y-3 text-xs">
        <p>
          Use modelos de fichas de NPC existentes. Desafios e perigos são
          anotações do GM: não rolam dados nem aplicam efeitos.
        </p>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={busy}
          onClick={() => void refresh(activeCampaign)}
        >
          Consultar preparação
        </Button>
        {view && (
          <label className="block">
            Campanha
            <NativeSelect
              className={field}
              value={activeCampaign}
              disabled={busy}
              onChange={(event) => {
                const next = event.target.value;
                setCampaignId(next);
                selectSheet("");
                pendingId.current = null;
                setObstacle(emptyObstacle);
                void refresh(next);
              }}
            >
              <option value="">Selecione uma campanha</option>
              {view.campaigns.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
        {view && activeCampaign && (
          <>
            <section
              aria-label="Modelos de NPC"
              className="space-y-2 border-t border-slate-700 pt-2"
            >
              <h3 className="font-medium">Modelo de NPC de campanha</h3>
              <label className="block">
                Ficha própria vinculada
                <NativeSelect
                  className={field}
                  value={sheetId}
                  onChange={(event) => selectSheet(event.target.value)}
                >
                  <option value="">Selecione uma ficha</option>
                  {view.sheets.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              {sheetId && (
                <>
                  <label className="block">
                    Papel
                    <NativeSelect
                      className={field}
                      value={role}
                      onChange={(event) => {
                        setRole(event.target.value as ThreatRole);
                        setAnimalMinion(false);
                      }}
                    >
                      {Object.entries(ROLE_LABEL).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  {role === "animal" && (
                    <label className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={animalMinion}
                        onChange={(event) =>
                          setAnimalMinion(event.target.checked)
                        }
                      />{" "}
                      Animal tratado como lacaio
                    </label>
                  )}
                  <label className="block">
                    NP estimado pelo GM (opcional; não é orçamento de
                    personagem)
                    <Input
                      className={field}
                      type="number"
                      min="0"
                      max="50"
                      value={estimatedPowerLevel}
                      onChange={(event) =>
                        setEstimatedPowerLevel(event.target.value)
                      }
                    />
                  </label>
                  <label className="block">
                    Contexto, objetivo e atuação na cena
                    <Textarea
                      className={field}
                      value={context}
                      maxLength={2000}
                      onChange={(event) => setContext(event.target.value)}
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !context.trim()}
                    onClick={() =>
                      void refresh(activeCampaign, {
                        action: "save-npc",
                        campaignId: activeCampaign,
                        draft: {
                          sheetId,
                          role,
                          animalMinion,
                          context,
                          estimatedPowerLevel:
                            estimatedPowerLevel === ""
                              ? null
                              : Number(estimatedPowerLevel),
                        },
                      })
                    }
                  >
                    Salvar modelo e ler estatísticas da ficha
                  </Button>
                </>
              )}
              {template && (
                <>
                  <p>
                    {ROLE_LABEL[template.role]} · {template.label} · ficha v
                    {template.sheetVersion}
                    {template.estimatedPowerLevel === null
                      ? ""
                      : ` · NP estimado ${template.estimatedPowerLevel}`}
                  </p>
                  <p>
                    {template.abilities
                      .map(({ id, value }) => `${id} ${value}`)
                      .join(" · ")}
                  </p>
                  <p>
                    {template.defenses
                      .map(({ id, value }) => `${id} ${value}`)
                      .join(" · ")}
                  </p>
                  {template.powers.length > 0 && (
                    <p>Poderes: {template.powers.join(", ")}</p>
                  )}
                  {template.effects?.length > 0 && (
                    <p>
                      Efeitos:{" "}
                      {template.effects
                        .map(({ label, rank }) => `${label} ${rank}`)
                        .join(" · ")}
                    </p>
                  )}
                  {template.usesMinionRules && (
                    <p>
                      Lacaio: as regras especiais de combate são arbitradas pelo
                      GM; este rótulo não muda o motor.
                    </p>
                  )}
                  <label className="block">
                    NPC desta ficha já incluído no Encontro
                    <NativeSelect
                      className={field}
                      value={participantId}
                      onChange={(event) => setParticipantId(event.target.value)}
                    >
                      <option value="">Selecione um NPC</option>
                      {options.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || !participantId || !view.canLink}
                    onClick={() =>
                      void refresh(activeCampaign, {
                        action: "link-npc",
                        campaignId: activeCampaign,
                        sheetId,
                        participantId,
                      })
                    }
                  >
                    Vincular modelo ao NPC existente
                  </Button>
                </>
              )}
            </section>
            <section
              aria-label="Desafios e perigos"
              className="space-y-2 border-t border-slate-700 pt-2"
            >
              <h3 className="font-medium">Desafio ou perigo desta cena</h3>
              {!view.canLink ? (
                <p>
                  É necessário um encontro com ficha vinculada a esta campanha,
                  sem NPC de outra campanha.
                </p>
              ) : (
                <>
                  <label className="block">
                    Tipo
                    <NativeSelect
                      className={field}
                      value={obstacle.kind}
                      onChange={(event) =>
                        setObstacle({
                          ...obstacle,
                          kind: event.target.value as ObstacleKind,
                        })
                      }
                    >
                      {Object.entries(OBSTACLE_LABEL).map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                  <label className="block">
                    Nome{" "}
                    <Input
                      className={field}
                      value={obstacle.label}
                      maxLength={100}
                      onChange={(e) =>
                        setObstacle({ ...obstacle, label: e.target.value })
                      }
                    />
                  </label>
                  <label className="block">
                    Teste ou resistência{" "}
                    <Input
                      className={field}
                      value={obstacle.check}
                      maxLength={120}
                      onChange={(e) =>
                        setObstacle({ ...obstacle, check: e.target.value })
                      }
                    />
                  </label>
                  <label className="block">
                    CD{" "}
                    <Input
                      className={field}
                      value={obstacle.difficulty}
                      min="0"
                      max="100"
                      type="number"
                      onChange={(e) =>
                        setObstacle({ ...obstacle, difficulty: e.target.value })
                      }
                    />
                  </label>
                  <label className="block">
                    Quando acontece{" "}
                    <Textarea
                      className={field}
                      value={obstacle.trigger}
                      maxLength={1200}
                      onChange={(e) =>
                        setObstacle({ ...obstacle, trigger: e.target.value })
                      }
                    />
                  </label>
                  <label className="block">
                    Efeito a arbitrar{" "}
                    <Textarea
                      className={field}
                      value={obstacle.effect}
                      maxLength={2000}
                      onChange={(e) =>
                        setObstacle({ ...obstacle, effect: e.target.value })
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      busy ||
                      ![
                        "label",
                        "check",
                        "difficulty",
                        "trigger",
                        "effect",
                      ].every((key) =>
                        obstacle[key as keyof typeof obstacle].trim(),
                      )
                    }
                    onClick={() => void saveObstacle()}
                  >
                    Salvar no Encontro sem executar
                  </Button>
                </>
              )}
            </section>
          </>
        )}
        {view?.prep && (
          <section
            aria-label="Preparação vinculada"
            className="space-y-2 border-t border-slate-700 pt-2"
          >
            <h3 className="font-medium">Preparação vinculada ao Encontro</h3>
            {view.prep.npcs.map(({ participantId, template }) => (
              <p key={participantId}>
                {template.label} · {ROLE_LABEL[template.role]} ·{" "}
                {template.context}
              </p>
            ))}
            {view.prep.obstacles.map((item) => (
              <div
                key={item.id}
                className="rounded border border-slate-700 p-2"
              >
                <p>
                  {OBSTACLE_LABEL[item.kind]} · {item.label} · {item.check} CD{" "}
                  {item.difficulty}
                </p>
                <p>Gatilho: {item.trigger}</p>
                <p>Efeito: {item.effect}</p>
                {view.canLink && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => editObstacle(item)}
                  >
                    Editar
                  </Button>
                )}
              </div>
            ))}
          </section>
        )}
        {view?.prep && <EncounterEnvironmentalHazards encounterId={encounterId} getToken={getToken} />}
        {error && (
          <p role="alert" className="text-red-300">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
