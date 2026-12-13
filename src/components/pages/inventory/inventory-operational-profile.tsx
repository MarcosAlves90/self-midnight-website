import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { AssetDraft } from "./inventory-form";

type Profile = NonNullable<AssetDraft["preservedProfile"]>;

export function defaultOperationalProfile(value: string): Profile | undefined {
  switch (value) {
    case "close-damage":
    case "ranged-damage":
      return {
        kind: "weapon",
        category: value === "close-damage" ? "melee" : "ranged",
        effect: { effectId: "dano", rank: 1 },
        criticalRange: 20,
      };
    case "protection":
      return { kind: "armor", category: "archaic", protectionRank: 1 };
    case "shield":
      return { kind: "armor", category: "shield", activeDefenseBonus: 1 };
    case "multi-tool":
      return { kind: "tool", feature: "multi-tool" };
  }
}

export function operationalProfileChoice(profile: Profile): string {
  if (profile.sessionPreset) return profile.sessionPreset;
  if (profile.kind === "tool" && profile.feature === "multi-tool")
    return "multi-tool";
  if (
    profile.kind === "armor" &&
    profile.category === "shield" &&
    profile.limitedTo === undefined &&
    profile.protectionRank === undefined &&
    !profile.impervious
  )
    return "shield";
  if (
    profile.kind === "armor" &&
    (profile.category === "archaic" || profile.category === "modern") &&
    profile.limitedTo === undefined &&
    profile.activeDefenseBonus === undefined
  )
    return "protection";
  if (
    profile.kind === "weapon" &&
    profile.effect?.effectId === "dano" &&
    !(profile.category === "ranged" && profile.effect.strengthBased)
  )
    return profile.category === "melee" ? "close-damage" : "ranged-damage";
  return "preserved";
}

export function InventoryOperationalProfile({
  profile,
  onChange,
}: {
  profile: Profile;
  onChange: (profile: Profile) => void;
}) {
  const choice = operationalProfileChoice(profile);
  if (choice === "multi-tool")
    return (
      <p className="text-sm text-muted-foreground">
        O mestre decide quando a multiferramenta preparada reduz a penalidade de
        um reparo sem ferramentas adequadas.
      </p>
    );

  if (choice === "protection" && profile.kind === "armor")
    return (
      <div className="space-y-2">
        <Label htmlFor="asset-protection-rank">Graduação de Proteção</Label>
        <Input
          id="asset-protection-rank"
          type="number"
          min={1}
          step={1}
          value={profile.protectionRank || ""}
          onChange={(event) =>
            onChange({ ...profile, protectionRank: Number(event.target.value) })
          }
        />
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox
            checked={profile.impervious === true}
            onCheckedChange={(checked) =>
              onChange({ ...profile, impervious: checked === true })
            }
          />
          Impenetrável
        </label>
      </div>
    );

  if (choice === "shield" && profile.kind === "armor")
    return (
      <div className="space-y-1">
        <Label htmlFor="asset-shield-rank">Bônus de defesa ativa</Label>
        <Input
          id="asset-shield-rank"
          type="number"
          min={1}
          step={1}
          value={profile.activeDefenseBonus || ""}
          onChange={(event) =>
            onChange({
              ...profile,
              activeDefenseBonus: Number(event.target.value),
            })
          }
        />
        <p className="text-sm text-muted-foreground">
          O escudo preparado concede bônus de Aparar e Esquiva, dentro do limite
          de Nível de Poder.
        </p>
      </div>
    );

  if (
    profile.kind === "weapon" &&
    (choice === "close-damage" || choice === "ranged-damage")
  )
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="asset-damage-rank">Graduação de Dano</Label>
          <Input
            id="asset-damage-rank"
            type="number"
            min={1}
            step={1}
            value={profile.effect.rank || ""}
            onChange={(event) =>
              onChange({
                ...profile,
                effect: { ...profile.effect, rank: Number(event.target.value) },
              })
            }
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="asset-critical-threshold">Ameaça de crítico</Label>
          <NativeSelect
            id="asset-critical-threshold"
            value={profile.criticalRange}
            className="w-full"
            onChange={(event) =>
              onChange({
                ...profile,
                criticalRange: Number(event.target.value),
              })
            }
          >
            {[20, 19, 18, 17, 16].map((threshold) => (
              <option key={threshold} value={threshold}>
                {threshold === 20 ? "20" : `${threshold}–20`}
              </option>
            ))}
          </NativeSelect>
        </div>
        {profile.category === "melee" && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <Checkbox
              checked={profile.effect.strengthBased === true}
              onCheckedChange={(checked) => {
                const { strengthLimitRank, ...effect } = profile.effect;
                onChange({
                  ...profile,
                  effect: {
                    ...effect,
                    strengthBased: checked === true,
                    ...(checked === true
                      ? { strengthLimitRank: strengthLimitRank ?? 4 }
                      : {}),
                  },
                });
              }}
            />
            Baseado em Força
          </label>
        )}
        {profile.category === "melee" && profile.effect.strengthBased && (
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="asset-strength-limit">
              Limite de Força do item (Resistência)
            </Label>
            <Input
              id="asset-strength-limit"
              type="number"
              min={1}
              step={1}
              value={profile.effect.strengthLimitRank || ""}
              onChange={(event) =>
                onChange({
                  ...profile,
                  effect: {
                    ...profile.effect,
                    strengthLimitRank: Number(event.target.value),
                  },
                })
              }
            />
            <p className="text-sm text-muted-foreground">
              A Força acima do limite exige decisão do mestre e não gera ataque
              automático.
            </p>
          </div>
        )}
      </div>
    );

  return null;
}
