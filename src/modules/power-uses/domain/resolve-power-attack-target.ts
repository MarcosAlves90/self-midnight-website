import { isConfirmedCritical } from "../../combat-actions/domain/execute-attack";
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
  criticalThreatMinimum?: number;
}

export interface PowerAttackTargetResolution {
  resolution: AttackResolution;
  criticalHit: boolean;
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
              ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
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
              ...(request.criticalThreatMinimum === undefined ? {} : { criticalThreatMinimum: request.criticalThreatMinimum }),
      },
      rollD20,
    );

  return {
    resolution,
    criticalHit:
      request.criticalAllowed !== false &&
      ((defenseless?.criticalHit ?? false) || isConfirmedCritical(resolution)),
  };
}
