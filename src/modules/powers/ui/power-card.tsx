"use client";

import { useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ChevronDown, Ellipsis, Pencil, Sparkles, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { ACTION_LABELS, DURATION_LABELS, RANGE_LABELS } from "@/lib/powers";
import { cn } from "@/lib/utils";
import { calculatePowerTotalCost } from "@/modules/powers";
import { getEffectivePowerEffectAction } from "../domain/power-effect-profile";
import type { ViewMode } from "./index";
import { StaticArrayReadiness } from "./static-array-readiness";
import type { ActionType, DurationType, Power, RangeType } from "./types";

interface PowerCardProps {
  power: Power;
  onDelete?: (id: string) => void;
  onEdit?: (power: Power) => void;
  isEditMode: boolean;
  viewMode?: ViewMode;
}

const expandIcon =
  "ml-auto shrink-0 text-muted-foreground motion-safe:transition-transform group-data-[state=open]/trigger:rotate-180";

const imagePositions = {
  top: "object-top",
  bottom: "object-bottom",
  left: "object-left",
  right: "object-right",
  center: "object-center",
};

function PowerCover({ image, wide }: { image: Power["image"]; wide: boolean }) {
  return (
    <span
      className={cn(
        "relative isolate grid shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground",
        wide ? "h-28 border-b sm:h-36" : "h-12 w-14 rounded-md sm:h-14 sm:w-20",
      )}
      aria-hidden="true"
    >
      {image ? (
        <Image
          src={image.url}
          alt=""
          fill
          sizes={
            wide
              ? "(max-width: 767px) 100vw, 33vw"
              : "(max-width: 639px) 56px, 80px"
          }
          quality={70}
          className={cn(
            "object-cover",
            imagePositions[image.position ?? "center"] ?? "object-center",
          )}
        />
      ) : (
        <Sparkles className="size-6" />
      )}
    </span>
  );
}

export function PowerCard({
  power,
  onDelete,
  onEdit,
  isEditMode,
  viewMode = "estendido",
}: PowerCardProps) {
  const titleId = useId();
  const actionMenu = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [expandedArrangements, setExpandedArrangements] = useState(["primary"]);
  const [expandedEffects, setExpandedEffects] = useState<string[]>([]);

  const arrangements = useMemo(
    () => [
      {
        id: "primary",
        label: "Principal",
        name: power.primaryArrangementName || power.name || "Arranjo principal",
        effects: power.effects,
        modifiers: power.modifiers,
        options: power.effectOptions,
        rank: power.rank,
      },
      ...(power.alternatives ?? []).map((alternative) => ({
        id: alternative.id,
        label: "Alternativo",
        name: alternative.name || "Arranjo alternativo",
        effects: alternative.effects ?? [],
        modifiers: alternative.modifiers ?? [],
        options: alternative.effectOptions,
        rank: alternative.rank || power.rank,
      })),
    ],
    [power],
  );
  const cost = useMemo(() => calculatePowerTotalCost(power), [power]);
  const name = power.name || "Poder sem nome";
  const canManage = isEditMode && (onEdit || onDelete);

  return (
    <Card
      role="article"
      aria-labelledby={titleId}
      className="min-w-0 gap-0 overflow-hidden py-0"
    >
      <Collapsible>
        {viewMode === "blocos" && <PowerCover image={power.image} wide />}
        <CardHeader className="flex items-start gap-1 p-1">
          <h3 className="min-w-0 flex-1">
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="group/trigger h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal px-2 py-2 text-left"
              >
                {viewMode === "estendido" && power.image && (
                  <PowerCover image={power.image} wide={false} />
                )}
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span
                    id={titleId}
                    className="min-w-0 basis-full text-sm font-semibold wrap-anywhere sm:basis-auto"
                  >
                    {name}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    Rank {power.rank}
                  </span>
                  <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground tabular-nums">
                    {cost} PP
                  </span>
                </span>
                <ChevronDown aria-hidden="true" className={expandIcon} />
              </Button>
            </CollapsibleTrigger>
          </h3>

          {canManage && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  ref={actionMenu}
                  type="button"
                  variant="ghost"
                  size="toolbar-icon"
                  aria-label={`Ações de ${name}`}
                >
                  <Ellipsis aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {onEdit && (
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() => onEdit(power)}
                  >
                    <Pencil aria-hidden="true" />
                    Editar poder
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <DropdownMenuItem
                    variant="destructive"
                    className="min-h-11"
                    onSelect={() => setConfirmDelete(true)}
                  >
                    <Trash2 aria-hidden="true" />
                    Excluir poder
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </CardHeader>

        <CollapsibleContent>
          <Separator />
          <CardContent className="space-y-3 px-3 py-3 sm:px-4">
            <StaticArrayReadiness power={power} />

            {arrangements.map((arrangement) => (
              <Collapsible
                key={arrangement.id}
                open={expandedArrangements.includes(arrangement.id)}
                onOpenChange={(open) =>
                  setExpandedArrangements((previous) =>
                    open
                      ? [...previous, arrangement.id]
                      : previous.filter((id) => id !== arrangement.id),
                  )
                }
                className="rounded-lg border"
              >
                <CollapsibleTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="group/trigger h-auto min-h-11 w-full justify-start whitespace-normal px-3 py-2 text-left"
                  >
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      <span className="block text-xs text-muted-foreground">
                        {arrangement.label}
                      </span>
                      <span className="block">{arrangement.name}</span>
                    </span>
                    <ChevronDown aria-hidden="true" className={expandIcon} />
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-1.5 px-2 pb-2">
                  {arrangement.effects.length === 0 && (
                    <p className="px-1 py-2 text-sm text-muted-foreground">
                      Sem efeitos.
                    </p>
                  )}
                  {arrangement.effects.map((effect) => {
                    const options = arrangement.options?.[effect.id];
                    const effectKey = `${arrangement.id}-${effect.id}`;
                    const modifiers = arrangement.modifiers.filter((item) =>
                      item.appliesTo?.includes(effect.id),
                    );
                    const action = getEffectivePowerEffectAction(
                      effect.id,
                      options?.action ?? effect.action,
                      arrangement.modifiers,
                    );
                    const properties = [
                      ["Ação", ACTION_LABELS[action as ActionType]],
                      [
                        "Alcance",
                        RANGE_LABELS[
                          (options?.range || effect.range) as RangeType
                        ],
                      ],
                      [
                        "Duração",
                        DURATION_LABELS[
                          (options?.duration || effect.duration) as DurationType
                        ],
                      ],
                    ];
                    const description =
                      options?.description || effect.description;

                    return (
                      <Collapsible
                        key={effect.id}
                        open={expandedEffects.includes(effectKey)}
                        onOpenChange={(open) =>
                          setExpandedEffects((previous) =>
                            open
                              ? [...previous, effectKey]
                              : previous.filter((key) => key !== effectKey),
                          )
                        }
                        className="rounded-md bg-muted/45"
                      >
                        <CollapsibleTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            className="group/trigger h-auto min-h-11 w-full justify-start whitespace-normal px-2 py-2 text-left"
                          >
                            <span className="min-w-0 flex-1 wrap-anywhere">
                              {options?.customName || effect.name}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              GR {options?.rank ?? arrangement.rank}
                            </span>
                            <ChevronDown
                              aria-hidden="true"
                              className={expandIcon}
                            />
                          </Button>
                        </CollapsibleTrigger>
                        <CollapsibleContent className="space-y-2 px-2 pb-2 text-sm">
                          {description && (
                            <p className="wrap-anywhere text-muted-foreground">
                              {description}
                            </p>
                          )}
                          <dl className="space-y-1 rounded-md border bg-background/50 p-2">
                            {properties.map(([label, value]) => (
                              <div
                                key={label}
                                className="flex flex-wrap items-baseline justify-between gap-x-3"
                              >
                                <dt className="text-muted-foreground">
                                  {label}
                                </dt>
                                <dd className="min-w-0 wrap-anywhere">
                                  {value || "Não definido"}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          {modifiers.length > 0 && (
                            <dl className="space-y-1">
                              {modifiers.map((item) => (
                                <div
                                  key={item.id}
                                  className="min-w-0 wrap-anywhere"
                                >
                                  <dt className="font-medium">
                                    {item.modifier.type === "extra"
                                      ? "Extra"
                                      : "Falha"}
                                    : {item.modifier.name}
                                  </dt>
                                  <dd className="text-muted-foreground">
                                    {item.customDescription ||
                                      item.modifier.description}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          )}
                        </CollapsibleContent>
                      </Collapsible>
                    );
                  })}
                </CollapsibleContent>
              </Collapsible>
            ))}

            {power.notes && (
              <div className="space-y-1 text-sm">
                <p className="font-medium">Notas</p>
                <p className="wrap-anywhere whitespace-pre-wrap text-muted-foreground">
                  {power.notes}
                </p>
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>

      {canManage && onDelete && (
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              actionMenu.current?.focus();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir poder?</AlertDialogTitle>
              <AlertDialogDescription className="wrap-anywhere">
                O poder “{name}” será removido da ficha.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="min-h-11">
                Cancelar
              </AlertDialogCancel>
              <AlertDialogAction
                className={buttonVariants({
                  variant: "destructive",
                  size: "toolbar",
                })}
                onClick={() => onDelete(power.id)}
              >
                Excluir poder
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Card>
  );
}
