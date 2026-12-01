import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  new URL("./encounter-damage-action.tsx", import.meta.url),
  "utf8",
);

describe("EncounterDamageAction", () => {
  it("keeps explicit loading, empty, retry and execution states", () => {
    expect(source).toContain("Carregando ataques");
    expect(source).toContain("Nenhum ataque de Dano compatível");
    expect(source).toContain("Tentar novamente");
    expect(source).toContain("Resolvendo ataque…");
  });

  it("shows why direct Damage is ineligible and prevents submitting it", () => {
    expect(source).toContain("checkDirectDamageRange(");
    expect(source).toContain("selectedTargetRange?.eligible === true");
    expect(source).toContain("selectedTargetRange.message");
    const directSubmission = source.slice(
      source.indexOf("const execute ="),
      source.indexOf("const executeObject"),
    );
    expect(directSubmission).not.toContain("position");
    expect(directSubmission).not.toContain("attackPenalty:");
  });

  it("offers Charge only for close Damage and displays its persisted outcome", () => {
    expect(source).toContain(
      'chargeSelected && selectedAttack?.range === "close"',
    );
    expect(source).toContain("Como se deslocar");
    expect(source).toContain("chargeMode");
    expect(source).toMatch(/chargeDestination[,}]/);
    expect(source).toContain("encounter.state.lastCharge.outcome");
    expect(source).toContain("encounter.state.lastCharge.to");
    expect(source).not.toContain("chargeSpeedRank");
    expect(source).not.toContain("chargeAttackPenalty:");
  });

  it("shows persisted Damage resistance penalties and conditions without recomputing rules in UI", () => {
    expect(source).toContain("getDamageResistancePenalty(sessionParticipant)");
    expect(source).toContain("lastSummary.target.damageResistancePenalty");
    expect(source).toContain("sessionParticipant.conditions");
    expect(source).not.toContain("Dano acumulado");
    expect(source).not.toContain("targetToughness");
    expect(source).not.toContain("Math.random");
  });

  it("exposes Split Damage target selection and explicit rank allocation", () => {
    expect(source).toContain("Dano Dividido");
    expect(source).toContain("targetRanks");
    expect(source).toContain("encounter-damage-split-targets");
    expect(source).toContain("Usar Dano Dividido");
    expect(source).not.toContain("Math.random");
  });

  it("exposes Secondary Damage scheduling and canonical non-stacking feedback", () => {
    expect(source).toContain("Dano com Efeito Secundário");
    expect(source).toContain('mode: "secondary"');
    expect(source).toContain("secondaryEffect.dueTurnKey");
    expect(source).toContain("Efeitos Secundários do mesmo poder não");
    expect(source).toContain("se acumulam");
    expect(source).toContain("encounter-damage-secondary");
  });

  it("exposes Finishing Attack and Smash object targets without moving mechanics into React", () => {
    expect(source).toContain("objectTargets");
    expect(source).toContain("Finishing Attack");
    expect(source).toContain("Smash");
    expect(source).toContain('mode: "object"');
    expect(source).toContain("objectAttackMode");
    expect(source).toContain("selectedObjectIntent");
    expect(source).toContain("bend-break-destroy");
    expect(source).not.toContain("attackTotal =");
    expect(source).not.toContain("defenseClass =");
    expect(source).not.toContain("failureDegrees =");
    expect(source).not.toContain("Math.random");
  });

  it("exposes attached vehicle Damage targets and explicit Equipment damage modes", () => {
    expect(source).toContain("vehicleTargets");
    expect(source).toContain('mode: "vehicle"');
    expect(source).toContain("vehicleAssetId");
    expect(source).toContain("Defesa");
    expect(source).toContain("Toughness");
    expect(source).toContain("feature-loss");
    expect(source).toContain("circumstance-penalty");
    expect(source).toContain("compartilha a iniciativa");
    expect(source).not.toContain("Math.random");
  });

  it("exposes server-derived Close Burst Area Damage without client target selection", () => {
    expect(source).toContain("Dano em Área");
    expect(source).toContain('mode: "area-burst"');
    expect(source).toContain("30 pés");
    expect(source).toContain("Dodge");
    expect(source).toContain("Toughness");
    expect(source).not.toContain("selectedAreaTargetIds");
  });

  it("exposes Range Perception Burst Damage with declared evidence and no Dodge", () => {
    expect(source).toContain("areaPerceptions");
    expect(source).toContain("Range Perception");
    expect(source).toContain('mode: "area-perception"');
    expect(source).toContain("targetEvidence");
    expect(source).toContain("Origem X");
    expect(source).toContain("Origem Y");
    expect(source).toContain("sem teste de ataque ou Dodge");
    expect(source).toContain("areaPerceptionTargets");
    expect(source).not.toContain("selectedAreaPerceptionTargetIds");
    expect(source).not.toContain("Math.random");
  });

  it("exposes Ranged Burst Area Damage with server-derived selection and origin", () => {
    expect(source).toContain("areaRangedBursts");
    expect(source).toContain("Dano em Área à distância");
    expect(source).toContain('mode: "area-ranged-burst"');
    expect(source).toContain('shape: "burst"');
    expect(source).toContain("rangedAreaOriginX");
    expect(source).toContain("rangedAreaOriginY");
    expect(source).toContain("rangeFeet");
    expect(source).toContain("incluindo o usuário");
    expect(source).not.toContain("selectedRangedAreaTargetIds");
    expect(source).not.toContain("Math.random");
  });

  it("exposes Close Cone Area Damage with server-derived origin and selection", () => {
    expect(source).toContain("areaCloseCones");
    expect(source).toContain("Dano em Área Cone");
    expect(source).toContain('mode: "area-close-cone"');
    expect(source).toContain('shape: "cone"');
    expect(source).toContain("damage-area-close-cone-direction-x");
    expect(source).toContain("damage-area-close-cone-direction-y");
    expect(source).toContain("widthFeet");
    expect(source).toContain("lengthFeet");
    expect(source).toContain("origem é derivada da posição do ator");
    expect(source).not.toContain("selectedCloseConeAreaTargetIds");
    expect(source).not.toContain("Math.random");
  });

  it("exposes the server-derived Include Self state for Close Area Damage", () => {
    expect(source).toContain("includeSelf");
    expect(source).toContain("Afeta Usuário");
    expect(source).toContain("inclui o usuário");
  });

  it("exposes Close Line Area Damage with server-derived origin and selection", () => {
    expect(source).toContain("areaCloseLines");
    expect(source).toContain("Dano em Área Line");
    expect(source).toContain('mode: "area-close-line"');
    expect(source).toContain('shape: "line"');
    expect(source).toContain("damage-area-close-line-direction-x");
    expect(source).toContain("damage-area-close-line-direction-y");
    expect(source).toContain("widthFeet");
    expect(source).toContain("lengthFeet");
    expect(source).toContain("origem é derivada da posição do ator");
    expect(source).not.toContain("selectedCloseLineAreaTargetIds");
    expect(source).not.toContain("Math.random");
  });

  it("renders server-derived Line Area rank allocation without adding it to the request", () => {
    expect(source).toContain("areaApplications");
    expect(source).toContain("widthRank");
    expect(source).toContain("lengthRank");
    expect(source).toContain("graduações de Área");
    const lineExecution = source.slice(
      source.indexOf("const executeCloseLineArea"),
      source.indexOf("const executeRangedArea"),
    );
    expect(lineExecution).not.toContain("areaApplications");
    expect(lineExecution).not.toContain("widthRank");
    expect(lineExecution).not.toContain("lengthRank");
    expect(lineExecution).not.toContain("widthFeet");
    expect(lineExecution).not.toContain("lengthFeet");
  });
});

describe("EncounterDamageAction Ranged Line seam", () => {
  it("exposes server-derived Ranged Line controls without client geometry", () => {
    expect(source).toContain("areaRangedLines");
    expect(source).toContain("Dano em Área Line à distância");
    expect(source).toContain('mode: "area-ranged-line"');
    expect(source).toContain('shape: "line"');
    expect(source).toContain("rangedLineAreaOriginX");
    expect(source).toContain("rangedLineAreaOriginY");
    expect(source).toContain("rangedLineDirectionX");
    expect(source).toContain("rangedLineDirectionY");
    expect(source).toContain("areaApplications");
    expect(source).toContain("widthRank");
    expect(source).toContain("lengthRank");
    expect(source).toContain("widthFeet");
    expect(source).toContain("lengthFeet");
    expect(source).toContain("rangeFeet");
    expect(source).toContain("incluindo o usuário");

    const lineExecution = source.slice(
      source.indexOf("const executeRangedLineArea"),
      source.indexOf("const executePerceptionArea"),
    );
    expect(lineExecution).not.toContain("areaApplications");
    expect(lineExecution).not.toContain("widthRank");
    expect(lineExecution).not.toContain("lengthRank");
    expect(lineExecution).not.toContain("widthFeet");
    expect(lineExecution).not.toContain("lengthFeet");
    expect(lineExecution).not.toContain("targetIds");
  });
});

describe("EncounterDamageAction Perception Line seam", () => {
  it("exposes server-derived Perception Line controls and the existing evidence boundary", () => {
    expect(source).toContain("areaPerceptionLines");
    expect(source).toContain("Dano em Área Line por Percepção");
    expect(source).toContain('mode: "area-perception-line"');
    expect(source).toContain('shape: "line"');
    expect(source).toContain("perceptionLineAreaOriginX");
    expect(source).toContain("perceptionLineAreaOriginY");
    expect(source).toContain("perceptionLineDirectionX");
    expect(source).toContain("perceptionLineDirectionY");
    expect(source).toContain("targetEvidence");
    expect(source).toContain("areaApplications");
    expect(source).toContain("widthRank");
    expect(source).toContain("lengthRank");
    expect(source).toContain("widthFeet");
    expect(source).toContain("lengthFeet");
    expect(source).toContain("sem teste de ataque ou Dodge");
    expect(source).toContain("selectedPerceptionLineAreaTargetIds");
    expect(source).toMatch(/<Checkbox\s+checked=\{selectedPerceptionLineAreaTargetIds\.includes\(/);
    expect(source).toContain("selection");
    expect(source).toContain("selective");
    expect(source).not.toContain("Math.random");
  });

  it("offers the Power Attack tradeoff only on the ordinary Damage path", () => {
    expect(source).toContain("Ataque Poderoso");
    expect(source).toContain("selectedPowerAttackPenalty");
    expect(source).toContain("maxPowerAttackPenalty");
    expect(source).toContain("powerAttackPenalty: selectedPowerAttackPenalty");
  });

  it("shows and locks the server-stored Power Attack posture until the next turn", () => {
    expect(source).toContain("activePowerAttackPenalty");
    expect(source).toContain("powerAttackManeuver");
    expect(source).toContain("mantém até seu próximo turno");
    expect(source.replace(/\s+/g, "")).toContain(
      "disabled={(Boolean(selectedAttack)&&Boolean(attackTradeoff||activeTradeoff))||isExecuting||!selectedAttack||hasActivePowerAttack}",
    );
  });

  it("offers and locks Power Attack in the Multiattack flow and shows the applied rank", () => {
    expect(source).toContain('id="encounter-damage-multiattack-power-attack"');
    expect(source).toContain("selectedMultiattackPowerAttackPenalty");
    expect(source).toContain(
      "activePowerAttackPenalty ?? selectedMultiattackPowerAttackPenalty",
    );

    const executeMultiattack = source.slice(
      source.indexOf("const executeMultiattack = async"),
      source.indexOf("const executeSplit = async"),
    );
    expect(executeMultiattack).toContain("powerAttackPenalty:");
    expect(executeMultiattack).toContain("await load()");

    const multiattackSummary = source.slice(
      source.indexOf('<p className="font-medium">Multiataque resolvido</p>'),
      source.indexOf('<p className="font-medium">Dano Dividido resolvido</p>'),
    );
    expect(multiattackSummary).toContain("lastSummary.powerAttackPenalty");
    expect(multiattackSummary).toContain("lastSummary.effectiveDamageRank");
  });

  it("offers a locked Split Power Attack selection and allocates the effective total", () => {
    expect(source).toContain('id="encounter-damage-split-power-attack"');
    expect(source).toContain(
      "activePowerAttackPenalty ?? selectedSplitPowerAttackPenalty",
    );
    expect(source).toContain("const splitRankBudget =");
    expect(source).toContain(
      "(selectedSplit?.rank ?? 0) + splitPowerAttackPenalty",
    );
    expect(source.replace(/\s+/g, "")).toContain(
      "disabled={isExecuting||!selectedSplit||hasActivePowerAttack||Boolean(activeTradeoff)}",
    );
    expect(source).toContain("uma única jogada de ataque");
    const allocation = source.slice(
      source.indexOf("const selectedSplitRanks ="),
      source.indexOf("const orderedMultiattackTargetIds ="),
    );
    expect(allocation).toContain("splitRanksFor(splitRankBudget");
    expect(allocation).toContain("splitRankBudget");
    const execution = source.slice(
      source.indexOf("const executeSplit = async"),
      source.indexOf("const executeSecondary = async"),
    );
    expect(execution).toContain("powerAttackPenalty: splitPowerAttackPenalty");
    expect(execution).toContain("await load()");
    const summary = source.slice(
      source.indexOf('<p className="font-medium">Dano Dividido resolvido</p>'),
    );
    expect(summary).toContain("lastSummary.powerAttackPenalty");
    expect(summary).toContain("lastSummary.effectiveDamageRank");
  });
});
