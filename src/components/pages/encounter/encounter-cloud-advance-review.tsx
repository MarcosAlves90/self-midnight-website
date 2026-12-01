"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { CloudAreaSchedule } from "@/modules/power-uses/domain/cloud-area-schedule";
import type { ElevatedCloudReview } from "@/modules/encounter-session-state/application/elevated-cloud-review";

export function EncounterCloudAdvanceReview({
  encounter,
  version,
  schedules,
  isGm,
  onClose,
  onConfirm,
}: {
  encounter: EncounterDocument;
  version: number;
  schedules: readonly CloudAreaSchedule[];
  isGm: boolean;
  onClose: () => void;
  onConfirm: (review: ElevatedCloudReview) => void;
}) {
  const [heights, setHeights] = useState<Record<string, string>>({});
  const [barriers, setBarriers] = useState<Record<string, boolean>>({});
  const changed = version !== encounter.version;
  const rows = schedules.map((schedule) => ({
    scheduleId: schedule.id,
    targetZ: heights[schedule.id]?.trim()
      ? Number(heights[schedule.id])
      : Number.NaN,
    solidBarrier: barriers[schedule.id] === true,
  }));
  const canConfirm =
    isGm &&
    !changed &&
    rows.length > 0 &&
    rows.every(({ targetZ }) => Number.isSafeInteger(targetZ));
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirmar a Nuvem elevada</DialogTitle>
          <DialogDescription>
            {isGm
              ? "A Nuvem ficou no mesmo lugar. Confirme a altura atual e marque só as barreiras que bloqueiam totalmente o efeito."
              : "Peça ao mestre para confirmar a posição atual antes de passar o turno."}
          </DialogDescription>
        </DialogHeader>
        {changed && (
          <p role="status">O encontro mudou. Feche e reabra a confirmação.</p>
        )}
        {isGm &&
          schedules.map((schedule, index) => {
            const participantId = schedule.target.targetId;
            const target =
              encounter.state.participants[participantId]?.label ?? "Alvo";
            return (
              <fieldset
                className="space-y-2 rounded-md border border-border p-3"
                key={schedule.id}
                disabled={changed}
              >
                <legend className="px-1 font-medium">
                  {schedule.power.name}: {target}
                </legend>
                <p className="text-sm text-muted-foreground">
                  Centro da Nuvem: {schedule.elevation?.originZ} pés de altura.
                </p>
                <label
                  className="grid gap-1"
                  htmlFor={"cloud-target-height-" + index}
                >
                  Altura atual em pés
                  <Input
                    id={"cloud-target-height-" + index}
                    type="number"
                    step="1"
                    value={heights[schedule.id] ?? ""}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setHeights((old) => ({ ...old, [schedule.id]: value }));
                    }}
                  />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={barriers[schedule.id] === true}
                    onCheckedChange={(state) => {
                      const checked = (state === true);
                      setBarriers((old) => ({
                        ...old,
                        [schedule.id]: checked,
                      }));
                    }}
                  />
                  Barreira sólida completa
                </label>
              </fieldset>
            );
          })}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {isGm ? "Cancelar" : "Fechar"}
          </Button>
          {isGm && (
            <Button
              type="button"
              disabled={!canConfirm}
              onClick={() => onConfirm({ expectedVersion: version, rows })}
            >
              Confirmar e avançar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
