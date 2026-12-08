import type {
  CheckModifier,
  CheckTrait,
  D20Roller,
} from "../../check-resolution";
import {
  resolveAttack,
  resolveDefenselessAttack,
  type AttackResolution,
  type AttackTarget,
  type DefenselessAttackMode,
} from "../../combat-resolution";

export interface PowerAttackTargetResolutionRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  checkTrait?: CheckTrait;
  modifiers: readonly CheckModifier[];
  targetDefense: AttackTarget;
  defenselessMode?: DefenselessAttackMode;
  criticalAllowed?: boolean;
}

export interface PowerAttackTargetResolution {
  resolution: AttackResolution;
  criticalHit: boolean;
}

function isConfirmedNaturalCritical(resolution: AttackResolution): boolean {
  return (
    resolution.check.naturalResult === "attack-threat" &&
    resolution.check.total >= resolution.check.request.target.value
  );
}

export function resolvePowerAttackTarget(
  request: PowerAttackTargetResolutionRequest,
  rollD20?: D20Roller,
): PowerAttackTargetResolution {
  const defenseless =
    request.defenselessMode === undefined
      ? undefined
      : resolveDefenselessAttack(
          {
            attack: {
              attackerId: request.attackerId,
              targetId: request.targetId,
              effectId: request.effectId,
              ...(request.checkTrait === undefined
                ? {}
                : { checkTrait: request.checkTrait }),
              modifiers: request.modifiers,
              targetDefense: request.targetDefense,
            },
            mode: request.defenselessMode,
          },
          rollD20,
        );
  const resolution =
    defenseless?.attack ??
    resolveAttack(
      {
        attackerId: request.attackerId,
        targetId: request.targetId,
        effectId: request.effectId,
        ...(request.checkTrait === undefined
          ? {}
          : { checkTrait: request.checkTrait }),
        modifiers: request.modifiers,
        targetDefense: request.targetDefense,
      },
      rollD20,
    );

  return {
    resolution,
    criticalHit:
      request.criticalAllowed !== false &&
      ((defenseless?.criticalHit ?? false) || isConfirmedNaturalCritical(resolution)),
  };
}
