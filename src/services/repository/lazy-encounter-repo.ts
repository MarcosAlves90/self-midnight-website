import { isLocalMode } from "@/lib/runtime-mode";
import type { EncounterEvent } from "@/modules/encounter-state";
import {
  type CreateEncounterInput,
  type EncounterDocument,
  type EncounterRepository,
  type EncounterUnsubscribe,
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
    event: EncounterEvent,
  ): Promise<EncounterDocument> {
    return (await this.getRepository()).applyEvent(encounterId, event);
  }
}
