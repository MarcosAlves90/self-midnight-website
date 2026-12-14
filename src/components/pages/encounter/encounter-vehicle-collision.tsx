"use client";

import { getEffectiveVehicleMovements } from "@/modules/character-assets/domain/vehicle-construction";

import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { useRef, useState, type FormEvent } from "react";
import type { EncounterEquipmentLifecycleProps } from "./encounter-equipment-lifecycle";
import type { EquipmentVehicleMovementMode } from "@/modules/character-assets";
import { Button } from "@/components/ui/button";

export function EncounterVehicleCollision({
  encounter,
  isApplying,
  onApplyEvent,
}: EncounterEquipmentLifecycleProps) {
  const [vehicleId, selectVehicle] = useState("");
  const [targetId, selectTarget] = useState("");
  const [mode, selectMode] = useState<EquipmentVehicleMovementMode | "">("");
  const [rank, setRank] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const request = useRef<{ fingerprint: string; key: string } | null>(null);
  const entries = Object.values(encounter.state.participants);
  const vehicles = entries.filter((p) => p.vehicleAssetId && p.vehicleProfile);
  const selected = vehicles.find(({ id }) => id === vehicleId);
  const targets = entries.filter(
    (p) =>
      p.id !== vehicleId &&
      (p.kind === "object" || (p.vehicleAssetId && p.vehicleProfile)),
  );
  const reports = Object.values(encounter.vehicleCollisionLedger ?? {}).sort(
    (a, b) => b.encounterVersion - a.encounterVersion,
  );
  const allowed = encounter.state.started && encounter.status === "active";
  const selectClass =
    "rounded border border-slate-700 bg-slate-950 p-1.5 text-sm";
  if (!vehicles.length && !reports.length) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const damageRank = Number(rank);
    if (
      !allowed ||
      isApplying ||
      submitting ||
      !mode ||
      !selected ||
      !targets.some((p) => p.id === targetId) ||
      !rank.trim() ||
      !Number.isSafeInteger(damageRank) ||
      damageRank < 0 ||
      damageRank > Number.MAX_SAFE_INTEGER - 15
    )
      return;
    const draft = { vehicleId, targetId, movementMode: mode, damageRank };
    const fingerprint = JSON.stringify(draft);
    if (
      !request.current ||
      request.current.fingerprint !== fingerprint ||
      Object.hasOwn(encounter.vehicleCollisionLedger ?? {}, request.current.key)
    ) {
      request.current = { fingerprint, key: crypto.randomUUID() };
    }
    setSubmitting(true);
    try {
      await onApplyEvent({
        type: "resolve-vehicle-collision",
        idempotencyKey: request.current.key,
        ...draft,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      className="space-y-2 rounded border border-slate-700 p-3"
      aria-label="Colisão de veículos"
    >
      <h3 className="font-medium">Colisão de veículos</h3>
      <p className="text-sm">
        Posicione os pontos no mesmo local. O modo usa o perfil salvo; o mestre
        define a graduação de Dano. Não há cálculo automático pela velocidade
        nem Dano aos passageiros.
      </p>
      {allowed && (
        <form className="grid gap-2" onSubmit={submit}>
          <label className="grid gap-1">
            Veículo{" "}
            <NativeSelect
              className={selectClass}
              required
              value={vehicleId}
              onChange={(e) => {
                selectVehicle(e.target.value);
                selectMode("");
                selectTarget("");
              }}
            >
              <option value="">Selecione</option>
              {vehicles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.vehicleLabel ?? p.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1">
            Obstáculo ou veículo{" "}
            <NativeSelect
              className={selectClass}
              required
              value={targetId}
              onChange={(e) => selectTarget(e.target.value)}
            >
              <option value="">Selecione</option>
              {targets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.vehicleLabel ?? p.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1">
            Modo de deslocamento{" "}
            <NativeSelect
              className={selectClass}
              required
              value={mode}
              onChange={(e) =>
                selectMode(e.target.value as EquipmentVehicleMovementMode | "")
              }
            >
              <option value="">Selecione</option>
              {getEffectiveVehicleMovements(selected?.vehicleProfile).map((s) => (
                <option key={s.mode} value={s.mode}>
                  {s.mode} · graduação {s.rank}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1">
            Graduação de Dano definida pelo GM{" "}
            <Input
              className={selectClass}
              required
              type="number"
              min={0}
              max={Number.MAX_SAFE_INTEGER - 15}
              step={1}
              value={rank}
              onChange={(e) => setRank(e.target.value)}
            />
          </label>
          <Button type="submit" disabled={isApplying || submitting}>
            Resolver colisão
          </Button>
        </form>
      )}
      {reports.length > 0 && (
        <ul className="space-y-1 text-sm" aria-label="Histórico de colisões">
          {reports.map((r) => (
            <li key={r.command.idempotencyKey}>
              <strong>
                {r.vehicleLabel} × {r.targetLabel}
              </strong>{" "}
              ({r.position.x}, {r.position.y}) · Dano {r.command.damageRank}
              <ul>
                {r.results.map((x, i) => (
                  <li key={x.participantId}>
                    {i === 0 ? r.vehicleLabel : r.targetLabel}: {x.total} / CD{" "}
                    {x.dc} · {x.failed ? x.consequence : "resistiu"}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
