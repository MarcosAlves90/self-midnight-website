"use client";

import { STATUS_ATTRIBUTE_GRID, STATUS_PANEL } from "../status-layout";
import { StatusHeader } from "@/components/ui/status-controls";
import { memo, useCallback, useState } from "react";
import { EditToggle } from "@/components/ui/edit-toggle";
import { Tip } from "@/components/ui/tip";
import { AttributeCard } from "./attribute-card";
import { type AttributesGridProps, type Attribute } from "./types";
import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import { useAttributesContext } from "@/contexts/AttributesContext";
import { Button } from "@/components/ui/button";
import { getConstructAbilitySemantics } from "@/modules/constructs";
import { CONSTRUCT_BUYBACK_ABILITIES } from "@/modules/constructs/domain/types";

const AttributesGrid = memo(function AttributesGrid({
  disabled = false,
  editable = true,
}: Omit<
  AttributesGridProps,
  | "initialAttributes"
  | "onAttributesChange"
  | "initialBiotypes"
  | "onBiotypesChange"
> = {}) {
  const [isEditMode, setIsEditMode] = useState(false);
  const { attributes, updateAttributes, constructProfile, buyConstructAbility } = useAttributesContext();
  const semantics = getConstructAbilitySemantics(constructProfile);
  const absent = new Set<string>(semantics?.absentAbilityIds);
  const purchasable = semantics ? CONSTRUCT_BUYBACK_ABILITIES[semantics.basePair] : [];

  const isEditable = editable && isEditMode && !disabled;

  const toggleEditMode = useCallback(() => {
    setIsEditMode((prev) => !prev);
  }, []);

  const updateAttribute = useCallback(
    (id: string, changes: Partial<Attribute>) => {
      updateAttributes((prev) =>
        prev.map((attr) => (attr.id === id ? { ...attr, ...changes } : attr)),
      );
    },
    [updateAttributes],
  );

  const renderCards = (forceDisabled = false) => (
    <div className={STATUS_ATTRIBUTE_GRID}>
      {attributes.map((attr) => {
        const initialAttr = INITIAL_ATTRIBUTES.find((a) => a.id === attr.id);
        if (absent.has(attr.id)) {
          const buyback = purchasable.find((id) => id === attr.id);
          return (
            <div key={attr.id} className="space-y-2 self-stretch rounded-md border border-border bg-card p-3">
              <p className="text-sm font-medium">{attr.name}</p>
              <p className="text-xs text-muted-foreground">Atributo ausente</p>
              {buyback && isEditable && !forceDisabled && (
                <Button type="button" size="sm" variant="outline" aria-label={`Comprar ${attr.name} por 2 PP`} onClick={() => buyConstructAbility(buyback)}>
                  Comprar por 2 PP
                </Button>
              )}
            </div>
          );
        }
        return (
          <AttributeCard
            key={attr.id}
            id={attr.id}
            name={attr.name}
            abbreviation={attr.abbreviation}
            color={attr.color || initialAttr?.color || "gray"}
            value={attr.value}
            bonus={attr.bonus}
            type="attribute"
            description={attr.description || initialAttr?.description}
            disabled={disabled || forceDisabled}
            editable={isEditable && !forceDisabled}
            onValueChange={
              isEditable && !forceDisabled
                ? (value) => updateAttribute(attr.id, { value })
                : undefined
            }
            onBonusChange={
              isEditable && !forceDisabled
                ? (bonus) => updateAttribute(attr.id, { bonus })
                : undefined
            }
          />
        );
      })}
    </div>
  );

  return (
    <div className={STATUS_PANEL}>
      <StatusHeader
        className="mb-2"
        title={
          <Tip
            content={
              <div className="max-w-xs text-xs">
                Todo mundo tem certas habilidades básicas, que dizem o quão
                forte, rápido e esperto você é. Essas habilidades influenciavam
                a maioria das coisas que você pode fazer. Personagens mais
                fortes podem erguer mais peso, personagens mais ágeis se
                equilibram melhor, personagens mais durões conseguem absorver
                mais dano e assim por diante.
              </div>
            }
            side="top"
            align="start"
          >
            <span className="cursor-help decoration-dotted underline underline-offset-2">
              Atributos
            </span>
          </Tip>
        }
        actions={
          <EditToggle
            isActive={isEditMode}
            onToggle={toggleEditMode}
            label="Editar atributos"
            activeTitle="Desativar modo de edição"
            inactiveTitle="Ativar modo de edição"
          />
        }
      />

      {renderCards()}
    </div>
  );
});

export default AttributesGrid;
