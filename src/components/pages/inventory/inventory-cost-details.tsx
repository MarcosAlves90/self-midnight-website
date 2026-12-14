import type { CharacterAsset } from "@/modules/character-assets";
import type { AssetPricingDiagnosis } from "@/modules/character-assets/domain/canonical-asset-pricing";

import type { InventoryCampaignCharge } from "./inventory-browse";

export function InventoryCostDetails({ asset, pricing, issues, alternatePoints, sourceName, campaignCharge, campaignManaged }: {
  asset: CharacterAsset;
  pricing?: AssetPricingDiagnosis;
  issues?: readonly string[];
  alternatePoints?: number;
  sourceName?: string;
  campaignCharge?: InventoryCampaignCharge;
  campaignManaged?: boolean;
}) {
  const unit = asset.kind === "device" ? "PP" : "PE";
  const managed = !!(campaignManaged || campaignCharge);
  return <div className="mt-2 space-y-2 text-sm">
    <dl className="grid gap-2">
      <div>
        <dt className="font-medium">Origem</dt>
        <dd className="break-words text-muted-foreground">{managed ? "Orçamento da campanha"
          : sourceName ? `Catálogo: ${sourceName}`
          : asset.catalogSource ? "Cópia de uma versão anterior do catálogo"
          : asset.kind === "device" ? "Poderes vinculados na ficha" : "Inventário desta ficha"}</dd>
      </div>
      <div>
        <dt className="font-medium">Custo e validação</dt>
        <dd className="break-words text-muted-foreground">
          {campaignCharge ? campaignCharge.kind === "member"
            ? `Opção de ${campaignCharge.baseName ?? "um grupo da campanha"}. Custo declarado: ${asset.pointCost} PE; acréscimo no saldo da ficha: ${alternatePoints ?? campaignCharge.points} PE.`
            : `Cota da ficha: ${alternatePoints ?? campaignCharge.points} PE de ${campaignCharge.canonicalPoints} PE do grupo na campanha.`
            : managed ? "Cota da campanha indisponível para consulta nesta ficha."
            : pricing?.status === "narrative" ? "Item narrativo: sem custo em PE e sem efeito automático."
            : pricing?.status === "manual-legacy" ? `${asset.pointCost} PE informados na ficha; custo não certificado.`
            : pricing?.status === "unsupported" ? `${asset.pointCost} ${unit} registrados. Configuração sem cálculo confirmado; confira os vínculos ou peça revisão ao mestre.`
            : pricing?.status === "discrepancy" ? `Registrado: ${pricing.declared} ${unit}. Cálculo: ${pricing.expected} ${unit}.${pricing.modifiersDiffer ? " A configuração de Removível ou Indestrutível também difere." : ""} Confira antes de aplicar.`
            : `${asset.pointCost} ${unit}${pricing?.status === "consistent" ? " conferidos pela fórmula de custo" : " registrados"}.`}
          {alternatePoints !== undefined && !managed && ` Cota do grupo: ${alternatePoints} PE; custo declarado do item: ${asset.pointCost} PE.`}
        </dd>
        {asset.kind === "device" && <dd className="text-muted-foreground">
          Nenhum PP adicional é cobrado aqui: poderes vinculados contam em Poderes.
        </dd>}
        {pricing?.status !== "narrative" && <dd className="text-muted-foreground">
          Custo calculado não significa que o item esteja pronto ou possa ser usado nesta Mesa.
        </dd>}
      </div>
    </dl>
    {issues && issues.length > 0 && <div className="space-y-1">
      <p className="font-medium">Pendências na ficha</p>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        {issues.map((message) => <li className="break-words" key={message}>{message}</li>)}
      </ul>
    </div>}
  </div>;
}
