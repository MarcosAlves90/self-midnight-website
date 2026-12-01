"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useId, useState } from "react";
import {
  reviewStaticDamageArray,
  selectVerifiedStaticPreview,
} from "../domain/static-array-readiness";
import type { Power } from "../domain/types";

export function StaticArrayReadiness({ power }: { power: Power }) {
  const id = useId();
  const [memberId, setMemberId] = useState("");
  const review = reviewStaticDamageArray(power);
  if (review.status === "not-an-array") return null;
  if (review.status !== "eligible") {
    return (
      <div className="rounded border border-amber-500/30 p-2 text-xs text-amber-200">
        <p>
          {review.status === "ineligible"
            ? "Arranjo não elegível"
            : "Arranjo não avaliável"}
        </p>
        <p>{review.reason}</p>
        <p>Nenhum alternativo foi habilitado no encontro.</p>
      </div>
    );
  }
  const member =
    selectVerifiedStaticPreview(review, memberId) ?? review.members[0];
  return (
    <div className="grid gap-2 rounded border border-emerald-500/30 p-2 text-xs text-zinc-200">
      <p>
        {review.primaryBudget} PP de limite por membro ·{" "}
        {review.constructionCost} PP de custo do arranjo.
      </p>
      <label htmlFor={id}>
        Prévia de um membro (não ativa nem troca poderes)
      </label>
      <NativeSelect
        id={id}
        className="rounded border bg-background p-1"
        value={member.id}
        onChange={(event) => setMemberId(event.target.value)}
      >
        {review.members.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </NativeSelect>
      <p>
        Graduação {member.rank} · {member.cost} PP · ação padrão · {member.range === "perto" ? "de perto" : "à distância"} ·
        instantâneo · um alvo · {member.resistance} CD {member.resistanceDC}.
      </p>
      <p>
        Verificação da ficha, não aprovação do tema pelo mestre. A seleção na ficha não altera o membro ativo no encontro.
      </p>
    </div>
  );
}
