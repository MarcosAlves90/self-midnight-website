import type { EncounterSensoryOptions } from "@/modules/encounter-session-state/application/execute-sensory-contact";
import type { SensoryEncounterCommand } from "@/modules/encounter-session-state/application/sensory-encounter-command";
import type { SensoryReceiptView } from "@/modules/encounter-session-state/application/sensory-private-receipt";
import type { EncounterPersonalPowerOptions } from "@/modules/encounter-session-state/application/personal-power-options";
import { type EncounterObjectPowerOptions } from "@/modules/encounter-session-state/application/object-power-profile";
import type { FortuneCommand, FortuneOptions } from "@/modules/hero-point-uses/domain/fortune-command";
import type { EncounterArrayInput, EncounterArrayOptions } from "@/modules/power-uses/domain/encounter-array-selection";
import type { InterposeCommand } from "@/modules/encounter-session-state/application/interpose-damage";
import type { DemoralizeInput } from "@/modules/encounter-session-state";
import type { ComplicationProposalCommand } from "@/modules/encounter-session-state/application/complication-proposals";
import { isLocalMode } from "@/lib/runtime-mode";
import type { EncounterEventCommand } from "@/modules/encounter-state";
import {
  type CreateEncounterInput,
  type DuplicateEncounterInput,
  type EncounterCureExecution,
  type EncounterCureOptions,
  type EncounterAfflictionAttackExecution,
  type EncounterAfflictionAttackOptions,
  type EncounterCharacterOption,
  type EncounterComplicationExecution,
  type EncounterComplicationOptions,
  type EncounterHeroPointGrantExecution,
  type EncounterDamageAttackOptions,
  type EncounterDamageExecution,
  type EncounterNaturalDamageRecoveryExecution,
  type EncounterNaturalDamageRecoveryOptions,
  type EncounterDocument,
  type EncounterNullifyAttackExecution,
  type EncounterNullifyAttackOptions,
  type EncounterNullifyAreaExecution,
  type EncounterNullifyAreaOptions,
  type EncounterNullifySimultaneousExecution,
  type EncounterNullifySimultaneousOptions,
  type EncounterRepository,
  type EncounterUnsubscribe,
  type ExecuteEncounterAfflictionInput,
  type ExecuteEncounterCureInput,
  type ExecuteEncounterDamageInput,
  type ExecuteEncounterNaturalDamageRecoveryInput,
  type ExecuteEncounterComplicationInput,
  type ExecuteEncounterHeroPointGrantInput,
  type ExecuteEncounterNullifyInput,
  type ExecuteEncounterNullifyAreaInput,
  type ExecuteEncounterNullifySimultaneousInput,
  type EncounterTeamAfflictionAttackExecution,
  type EncounterTeamAfflictionAttackOptions,
  type ExecuteEncounterTeamAfflictionInput,
  type EncounterTeamDamageAttackExecution,
  type EncounterTeamDamageAttackOptions,
  type ExecuteEncounterTeamDamageInput,
  type EncounterTeamWeakenAttackExecution,
  type EncounterTeamWeakenAttackOptions,
  type ExecuteEncounterTeamWeakenInput,
  type EncounterWeakenAttackExecution,
  type EncounterWeakenAttackOptions,
  type ExecuteEncounterWeakenInput,
} from "./encounter-repo";
import { LocalEncounterRepository } from "./local-encounter-repo";


export class LazyEncounterRepository implements EncounterRepository {
  private repositoryPromise: Promise<EncounterRepository> | null = null;

  constructor(
    public readonly userId: string,
    public readonly isAdministrator: boolean,
  ) {}

  private getRepository(): Promise<EncounterRepository> {
    if (!this.repositoryPromise) {
      this.repositoryPromise = isLocalMode
        ? Promise.resolve(
            new LocalEncounterRepository(this.userId, this.isAdministrator),
          )
        : import("./firebase-encounter-repo").then(
            ({ FirebaseEncounterRepository }) =>
              new FirebaseEncounterRepository(
                this.userId,
                this.isAdministrator,
              ),
          );
    }
    return this.repositoryPromise;
  }

  async createEncounter(
    input: CreateEncounterInput,
  ): Promise<EncounterDocument> {
    return (await this.getRepository()).createEncounter(input);
  }

  async updateTabletop(encounterId: string, command: import("./encounter-repo").TabletopCommand): Promise<EncounterDocument> {
    return (await this.getRepository()).updateTabletop(encounterId, command);
  }

  async listTabletopGuests(encounterId: string): Promise<import("./encounter-repo").TabletopGuest[]> {
    return (await this.getRepository()).listTabletopGuests(encounterId);
  }

  async listTabletopSheetOffers(encounterId: string): Promise<import("./encounter-repo").TabletopSheetOffer[]> {
    return (await this.getRepository()).listTabletopSheetOffers(encounterId);
  }

  async duplicateEncounter(
    encounterId: string,
    input: DuplicateEncounterInput,
  ): Promise<EncounterDocument> {
    return (await this.getRepository()).duplicateEncounter(encounterId, input);
  }

  async listAvailableCharacters(
    userId: string,
  ): Promise<EncounterCharacterOption[]> {
    return (await this.getRepository()).listAvailableCharacters(userId);
  }

  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    onError?: (error: Error) => void,
  ): EncounterUnsubscribe {
    let active = true;
    let unsubscribe: EncounterUnsubscribe = () => {};

    void this.getRepository()
      .then((repository) => {
        if (active) {
          unsubscribe = repository.onAvailableEncounters(callback, onError);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          onError?.(cause instanceof Error ? cause : new Error(String(cause)));
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }

  async applyEvent(
    encounterId: string,
    event: EncounterEventCommand,
  ): Promise<EncounterDocument> {
    return (await this.getRepository()).applyEvent(encounterId, event);
  }

  async listNaturalDamageRecoveryOptions(
    encounterId: string,
  ): Promise<EncounterNaturalDamageRecoveryOptions> {
    return (await this.getRepository()).listNaturalDamageRecoveryOptions(
      encounterId,
    );
  }

  async executeNaturalDamageRecovery(
    encounterId: string,
    input: ExecuteEncounterNaturalDamageRecoveryInput,
  ): Promise<EncounterNaturalDamageRecoveryExecution> {
    return (await this.getRepository()).executeNaturalDamageRecovery(
      encounterId,
      input,
    );
  }

  async listComplicationProposals(encounterId: string) {
    return (await this.getRepository()).listComplicationProposals(encounterId);
  }

  async applyComplicationProposal(encounterId: string, input: ComplicationProposalCommand) {
    return (await this.getRepository()).applyComplicationProposal(encounterId, input);
  }

  async listComplicationOptions(
    encounterId: string,
  ): Promise<EncounterComplicationOptions> {
    return (await this.getRepository()).listComplicationOptions(encounterId);
  }

  async listFortuneOptions(encounterId: string, actorId: string): Promise<FortuneOptions> {
    return (await this.getRepository()).listFortuneOptions(encounterId, actorId);
  }

  async applyFortuneCommand(encounterId: string, command: FortuneCommand): Promise<EncounterDocument> {
    return (await this.getRepository()).applyFortuneCommand(encounterId, command);
  }

  async executeDemoralize(
    encounterId: string,
    input: DemoralizeInput,
  ): Promise<EncounterDocument> {
    return (await this.getRepository()).executeDemoralize(encounterId, input);
  }

  async executeComplication(
    encounterId: string,
    input: ExecuteEncounterComplicationInput,
  ): Promise<EncounterComplicationExecution> {
    return (await this.getRepository()).executeComplication(encounterId, input);
  }

  async executeHeroPointGrant(
    encounterId: string,
    input: ExecuteEncounterHeroPointGrantInput,
  ): Promise<EncounterHeroPointGrantExecution> {
    return (await this.getRepository()).executeHeroPointGrant(
      encounterId,
      input,
    );
  }

  async applyInterposeCommand(
    encounterId: string,
    command: InterposeCommand,
  ): Promise<EncounterDocument> {
    return (await this.getRepository()).applyInterposeCommand(
      encounterId,
      command,
    );
  }

  async listDynamicArrayOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterArrayOptions> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listDynamicArrayOptions(encounterId)
      : repository.listDynamicArrayOptions(encounterId, gmTurnVersion);
  }

  async allocateDynamicArray(
    encounterId: string,
    input: EncounterArrayInput,
    gmTurnVersion?: number,
  ): Promise<EncounterDocument> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.allocateDynamicArray(encounterId, input)
      : repository.allocateDynamicArray(encounterId, input, gmTurnVersion);
  }

  async listSensoryActionOptions(encounterId: string, actorId: string): Promise<EncounterSensoryOptions> {
    return (await this.getRepository()).listSensoryActionOptions(encounterId, actorId);
  }

  async listSensoryReceipts(encounterId: string, versions: readonly number[]): Promise<readonly SensoryReceiptView[]> {
    return (await this.getRepository()).listSensoryReceipts(encounterId, versions);
  }

  async executeSensoryAction(encounterId: string, command: SensoryEncounterCommand): Promise<SensoryReceiptView> {
    return (await this.getRepository()).executeSensoryAction(encounterId, command);
  }

  async listPersonalPowerOptions(encounterId: string, chosenActorId?: string): Promise<EncounterPersonalPowerOptions> {
    return (await this.getRepository()).listPersonalPowerOptions(encounterId, chosenActorId);
  }

  async listObjectPowerOptions(encounterId: string): Promise<EncounterObjectPowerOptions> {
    return (await this.getRepository()).listObjectPowerOptions(encounterId);
  }

  async listDamageAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterDamageAttackOptions> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listDamageAttackOptions(encounterId)
      : repository.listDamageAttackOptions(encounterId, gmTurnVersion);
  }

  async executeDamageAttack(
    encounterId: string,
    input: ExecuteEncounterDamageInput,
    gmTurnVersion?: number,
  ): Promise<EncounterDamageExecution> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeDamageAttack(encounterId, input)
      : repository.executeDamageAttack(encounterId, input, gmTurnVersion);
  }

  async listCureOptions(encounterId: string, gmTurnVersion?: number): Promise<EncounterCureOptions> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listCureOptions(encounterId) : repository.listCureOptions(encounterId, gmTurnVersion);
  }

  async executeCure(
    encounterId: string,
    input: ExecuteEncounterCureInput,
    gmTurnVersion?: number,
  ): Promise<EncounterCureExecution> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeCure(encounterId, input) : repository.executeCure(encounterId, input, gmTurnVersion);
  }

  async listNullifyAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAttackOptions> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listNullifyAttackOptions(encounterId)
      : repository.listNullifyAttackOptions(encounterId, gmTurnVersion);
  }

  async executeNullifyAttack(
    encounterId: string,
    input: ExecuteEncounterNullifyInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAttackExecution> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeNullifyAttack(encounterId, input)
      : repository.executeNullifyAttack(encounterId, input, gmTurnVersion);
  }

  async listNullifyAreaOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAreaOptions> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listNullifyAreaOptions(encounterId)
      : repository.listNullifyAreaOptions(encounterId, gmTurnVersion);
  }

  async executeNullifyArea(
    encounterId: string,
    input: ExecuteEncounterNullifyAreaInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifyAreaExecution> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeNullifyArea(encounterId, input)
      : repository.executeNullifyArea(encounterId, input, gmTurnVersion);
  }

  async listNullifySimultaneousOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifySimultaneousOptions> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listNullifySimultaneousOptions(encounterId)
      : repository.listNullifySimultaneousOptions(encounterId, gmTurnVersion);
  }

  async executeNullifySimultaneous(
    encounterId: string,
    input: ExecuteEncounterNullifySimultaneousInput,
    gmTurnVersion?: number,
  ): Promise<EncounterNullifySimultaneousExecution> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeNullifySimultaneous(encounterId, input)
      : repository.executeNullifySimultaneous(encounterId, input, gmTurnVersion);
  }

  async listAfflictionAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterAfflictionAttackOptions> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listAfflictionAttackOptions(encounterId)
      : repository.listAfflictionAttackOptions(encounterId, gmTurnVersion);
  }

  async executeAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterAfflictionInput,
    gmTurnVersion?: number,
  ): Promise<EncounterAfflictionAttackExecution> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeAfflictionAttack(encounterId, input)
      : repository.executeAfflictionAttack(encounterId, input, gmTurnVersion);
  }

  async listTeamDamageAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamDamageAttackOptions> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listTeamDamageAttackOptions(encounterId)
      : repository.listTeamDamageAttackOptions(encounterId, gmTurnVersion);
  }

  async executeTeamDamageAttack(
    encounterId: string,
    input: ExecuteEncounterTeamDamageInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamDamageAttackExecution> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeTeamDamageAttack(encounterId, input)
      : repository.executeTeamDamageAttack(encounterId, input, gmTurnVersion);
  }

  async listTeamWeakenAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamWeakenAttackOptions> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listTeamWeakenAttackOptions(encounterId)
      : repository.listTeamWeakenAttackOptions(encounterId, gmTurnVersion);
  }

  async executeTeamWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterTeamWeakenInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamWeakenAttackExecution> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeTeamWeakenAttack(encounterId, input)
      : repository.executeTeamWeakenAttack(encounterId, input, gmTurnVersion);
  }

  async listTeamAfflictionAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamAfflictionAttackOptions> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listTeamAfflictionAttackOptions(encounterId)
      : repository.listTeamAfflictionAttackOptions(encounterId, gmTurnVersion);
  }

  async executeTeamAfflictionAttack(
    encounterId: string,
    input: ExecuteEncounterTeamAfflictionInput,
    gmTurnVersion?: number,
  ): Promise<EncounterTeamAfflictionAttackExecution> {
    if (gmTurnVersion !== undefined && isLocalMode) throw new Error("As ações desta ficha não estão disponíveis.");
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeTeamAfflictionAttack(encounterId, input)
      : repository.executeTeamAfflictionAttack(encounterId, input, gmTurnVersion);
  }

  async listWeakenAttackOptions(
    encounterId: string,
    gmTurnVersion?: number,
  ): Promise<EncounterWeakenAttackOptions> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.listWeakenAttackOptions(encounterId)
      : repository.listWeakenAttackOptions(encounterId, gmTurnVersion);
  }

  async executeWeakenAttack(
    encounterId: string,
    input: ExecuteEncounterWeakenInput,
    gmTurnVersion?: number,
  ): Promise<EncounterWeakenAttackExecution> {
    const repository = await this.getRepository();
    return gmTurnVersion === undefined ? repository.executeWeakenAttack(encounterId, input)
      : repository.executeWeakenAttack(encounterId, input, gmTurnVersion);
  }
}
