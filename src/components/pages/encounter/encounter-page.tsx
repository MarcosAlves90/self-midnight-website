"use client";

import { EncounterLinkedOffense } from "./encounter-linked-offense";
import { getActiveEncounterParticipantIdForUser } from "@/modules/encounter-state";
import { EncounterFortuneActions } from "./encounter-fortune-actions";
import type { FortuneCommand } from "@/modules/hero-point-uses/domain/fortune-command";
import type { DemoralizeInput } from "@/modules/encounter-session-state";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import type { UserProfile } from "@/services/user-service";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { isLocalMode } from "@/lib/runtime-mode";
import { getEncounterParticipantUserId, type EncounterEventCommand } from "@/modules/encounter-state";
import type {
  EncounterAfflictionAttackSummary,
  EncounterAfflictionAreaSummary,
  EncounterAfflictionMultiattackSummary,
  EncounterAfflictionSplitSummary,
  EncounterCureSummary,
  EncounterDamageSummary,
  EncounterNullifySummary,
  EncounterNullifyAreaSummary,
  EncounterNullifySimultaneousSummary,
  EncounterTeamAfflictionSummary,
  EncounterTeamDamageSummary,
  EncounterTeamWeakenSummary,
  EncounterWeakenAttackSummary,
  EncounterWeakenMultiattackSummary,
  EncounterWeakenSplitSummary,
} from "@/modules/encounter-session-state";
import { LazyEncounterRepository } from "@/services/repository/lazy-encounter-repo";
import type {
  CreateEncounterInput,
  EncounterComplicationExecution,
  EncounterComplicationOptions,
  EncounterDocument,
  EncounterHeroPointGrantExecution,
  EncounterNaturalDamageRecoverySummary,
  ExecuteEncounterAfflictionInput,
  ExecuteEncounterCureInput,
  ExecuteEncounterComplicationInput,
  ExecuteEncounterHeroPointGrantInput,
  ExecuteEncounterDamageInput,
  ExecuteEncounterNaturalDamageRecoveryInput,
  ExecuteEncounterNullifyInput,
  ExecuteEncounterNullifyAreaInput,
  ExecuteEncounterNullifySimultaneousInput,
  ExecuteEncounterTeamAfflictionInput,
  ExecuteEncounterTeamDamageInput,
  ExecuteEncounterTeamWeakenInput,
  ExecuteEncounterWeakenInput,
} from "@/services/repository/encounter-repo";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Archive, Grid3X3, Plus } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EncounterCounteringAction } from "./encounter-countering-action";
import { EncounterArchivePanel } from "./encounter-archive-panel";
import { EncounterDevicePanel } from "./encounter-device-panel";
import { EncounterGmPrep } from "./encounter-gm-prep";
import { EncounterStandaloneAdventure } from "./encounter-standalone-adventure";
import { EncounterLuck } from "./encounter-luck";
import { PageHeading } from "@/components/ui/page-heading";
import { TABLES_PATH } from "@/lib/table-route";
import { EncounterConsole } from "./encounter-console";
import { CreateTabletopForm, TabletopRoster } from "./tabletop-setup";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { EncounterSensoryPanel } from "./encounter-sensory-panel";
import { EncounterLiveConsole } from "./encounter-live-console";
import { EncounterMovementEffectControls } from "./encounter-movement-effect-controls";
import { EncounterProtectionControls } from "./encounter-protection-controls";
import { EncounterHeroPointAdjudications } from "./encounter-hero-point-adjudications";
import { EncounterSkeleton } from "./encounter-skeleton";
import { EncounterComplicationProposals } from "./encounter-complication-proposals";
import { EncounterAssessment } from "./encounter-assessment";
import { EncounterInformationOpportunity } from "./encounter-information-opportunity";
import { EncounterInvention } from "./encounter-invention";
import type { ComplicationProposalCommand } from "@/modules/encounter-session-state/application/complication-proposals";

function localUserProfile(user: User): UserProfile {
  return {
    id: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    updatedAt: new Date(),
  };
}

export function EncounterPage({ initialTableId }: { initialTableId?: string } = {}) {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { users, fetchUsers, isLoadingUsers } = useAdmin();
  const [encounters, setEncounters] = useState<EncounterDocument[]>([]);
  const [subscriptionStatus, setSubscriptionStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isConfiguring, setIsConfiguring] = useState(false);
  const [activeEncounterId, setActiveEncounterId] = useState<string | null>(
    initialTableId ?? null,
  );
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const requestedUsers = useRef(false);
  const mapsButtonRef = useRef<HTMLButtonElement>(null);
  const focusAfterMapChange = useRef<string | null>(null);

  const repository = useMemo(
    () => (user ? new LazyEncounterRepository(user.uid, isAdmin) : null),
    [isAdmin, user],
  );

  useEffect(() => {
    if (!repository || !user) return;

    let subscribed = true;
    const unsubscribe = repository.onAvailableEncounters(
      (nextEncounters) => {
        if (!subscribed) return;
        setEncounters(nextEncounters);
        setLoadedUserId(user.uid);
        setSubscriptionStatus("ready");
        setError(null);
      },
      (cause) => {
        if (!subscribed) return;
        setLoadedUserId(user.uid);
        setSubscriptionStatus("error");
        setError(cause.message || "Não foi possível acompanhar o encontro.");
      },
    );

    return () => {
      subscribed = false;
      unsubscribe();
    };
  }, [repository, user]);

  useEffect(() => {
    if (
      !isAdmin ||
      !isConfiguring ||
      isLocalMode ||
      requestedUsers.current ||
      users.length > 0 ||
      isLoadingUsers
    ) {
      return;
    }
    requestedUsers.current = true;
    void fetchUsers();
  }, [fetchUsers, isAdmin, isConfiguring, isLoadingUsers, users.length]);

  const participantUsers = useMemo(() => {
    if (!user) return users;

    const fallback = localUserProfile(user);
    const byId = new Map<string, UserProfile>([
      ...users.map((candidate) => [candidate.id, candidate] as const),
      [fallback.id, fallback],
    ]);
    return [...byId.values()].sort((left, right) =>
      (left.displayName ?? left.email ?? left.id).localeCompare(
        right.displayName ?? right.email ?? right.id,
        "pt-BR",
      ),
    );
  }, [user, users]);

  const activeEncounter = encounters.find((item) => item.id === activeEncounterId);
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusTableList = useRef(false);
  useEffect(() => {
    if (activeEncounter || !focusTableList.current) return;
    focusTableList.current = false;
    listHeadingRef.current?.focus();
  }, [activeEncounter]);
  const viewTableList = () => {
    focusTableList.current = true;
    if (window.location.search) window.history.replaceState(window.history.state, "", TABLES_PATH);
    setActiveEncounterId(null);
  };
  useEffect(() => {
    if (!activeEncounter || focusAfterMapChange.current !== activeEncounter.id)
      return;
    const frame = window.requestAnimationFrame(() => {
      if (focusAfterMapChange.current !== activeEncounter.id) return;
      focusAfterMapChange.current = null;
      mapsButtonRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeEncounter]);
  const selectMap = (id: string) => {
    if (id === activeEncounter?.id || isDuplicating) return;
    focusAfterMapChange.current = id;
    setActiveEncounterId(id);
  };

  const isLoading =
    authLoading ||
    !user ||
    subscriptionStatus === "loading" ||
    loadedUserId !== user?.uid;

  const createEncounter = async (input: CreateEncounterInput) => {
    if (!repository) return;
    setIsCreating(true);
    setError(null);
    try {
      const created = await repository.createEncounter({ ...input, prepareInitiative: true });
      setEncounters((current) => [
        created,
        ...current.filter((item) => item.id !== created.id),
      ]);
      focusAfterMapChange.current = created.id;
      setActiveEncounterId(created.id);
      setIsConfiguring(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível criar o encontro.",
      );
      throw cause;
    } finally {
      setIsCreating(false);
    }
  };

  const duplicateEncounter = async (title: string) => {
    if (!repository || !activeEncounter || isDuplicating) return;
    setIsDuplicating(true);
    setError(null);
    try {
      const duplicated = await repository.duplicateEncounter(
        activeEncounter.id,
        {
          title,
        },
      );
      setEncounters((current) => [
        duplicated,
        ...current.filter((item) => item.id !== duplicated.id),
      ]);
      focusAfterMapChange.current = duplicated.id;
      setActiveEncounterId(duplicated.id);
    } finally {
      setIsDuplicating(false);
    }
  };

  const loadEncounterCharacters = async (participantUserId: string) => {
    if (!repository) {
      throw new Error("Repositório de encontros indisponível.");
    }
    return repository.listAvailableCharacters(participantUserId);
  };

  const loadOwnTabletopCharacters = useCallback(async () => {
    if (!repository || !user) throw new Error("Não foi possível carregar suas fichas.");
    return repository.listAvailableCharacters(user.uid);
  }, [repository, user]);

  const tabletopId = activeEncounter?.id;
  const loadTabletopGuests = useCallback(async () => {
    if (!repository || !tabletopId) throw new Error("Mesa indisponível.");
    return repository.listTabletopGuests(tabletopId);
  }, [repository, tabletopId]);

  const applyEvent = async (
    event: EncounterEventCommand,
  ): Promise<EncounterDocument | undefined> => {
    if (!repository || !activeEncounter) return;
    setIsApplying(true);
    setError(null);
    try {
      const updated = await repository.applyEvent(activeEncounter.id, event);
      setEncounters((current) =>
        current.map((item) => (item.id === updated.id && item.version <= updated.version ? updated : item)),
      );
      return updated;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível aplicar o evento.",
      );
    } finally {
      setIsApplying(false);
    }
  };

  const loadPersonalPowerOptions = useCallback(async (actorId?: string) => {
    if (!repository || !activeEncounter) throw new Error("Encontro indisponível.");
    return repository.listPersonalPowerOptions(activeEncounter.id, actorId);
  }, [activeEncounter, repository]);

  const loadObjectPowerOptions = useCallback(async () => {
    if (!repository || !activeEncounter) throw new Error("Encontro indisponível.");
    return repository.listObjectPowerOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const loadDamageAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error("Encontro indisponível para executar Dano.");
    }
    return repository.listDamageAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeDamageAttack = useCallback(
    async (
      input: ExecuteEncounterDamageInput,
    ): Promise<EncounterDamageSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error("Encontro indisponível para executar Dano.");
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeDamageAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar o ataque de Dano.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadCureOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error("Encontro indisponível para executar Cura.");
    }
    return repository.listCureOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeCure = useCallback(
    async (input: ExecuteEncounterCureInput): Promise<EncounterCureSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error("Encontro indisponível para executar Cura.");
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeCure(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar Cura.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadNaturalDamageRecoveryOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error(
        "Encontro indisponível para executar recuperação natural de Dano.",
      );
    }
    return repository.listNaturalDamageRecoveryOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeNaturalDamageRecovery = useCallback(
    async (
      input: ExecuteEncounterNaturalDamageRecoveryInput,
    ): Promise<EncounterNaturalDamageRecoverySummary> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para executar recuperação natural de Dano.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeNaturalDamageRecovery(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar recuperação natural de Dano.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const proposalEncounterId = activeEncounter?.id;
  const loadComplicationProposals = useCallback(async () => {
    if (!repository || !proposalEncounterId) {
      throw new Error("Encontro indisponível.");
    }
    return repository.listComplicationProposals(proposalEncounterId);
  }, [repository, proposalEncounterId]);
  const applyComplicationProposal = useCallback(
    async (input: ComplicationProposalCommand) => {
      if (!repository || !proposalEncounterId) {
        throw new Error("Encontro indisponível.");
      }
      return repository.applyComplicationProposal(proposalEncounterId, input);
    },
    [repository, proposalEncounterId],
  );

  const loadComplicationOptions =
    useCallback(async (): Promise<EncounterComplicationOptions> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para registrar uma complicação.",
        );
      }
      return repository.listComplicationOptions(activeEncounter.id);
    }, [activeEncounter, repository]);

  const loadFortuneOptions = useCallback(async (actorId: string) => {
    if (!repository || !activeEncounter) throw new Error("Encontro indisponível.");
    return repository.listFortuneOptions(activeEncounter.id, actorId);
  }, [repository, activeEncounter]);

  const applyFortuneCommand = useCallback(async (command: FortuneCommand) => {
    if (!repository || !activeEncounter) throw new Error("Encontro indisponível.");
    setIsApplying(true);
    try {
      const updated = await repository.applyFortuneCommand(activeEncounter.id, command);
      setEncounters((current) => current.map((item) =>
        item.id === updated.id && item.version <= updated.version ? updated : item,
      ));
    } finally {
      setIsApplying(false);
    }
  }, [repository, activeEncounter]);

  const executeDemoralize = useCallback(
    async (input: DemoralizeInput): Promise<void> => {
      if (!repository || !activeEncounter)
        throw new Error("Encontro indisponível.");
      setIsApplying(true);
      try {
        const updated = await repository.executeDemoralize(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === updated.id && item.version <= updated.version
              ? updated
              : item,
          ),
        );
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const executeComplication = useCallback(
    async (
      input: ExecuteEncounterComplicationInput,
    ): Promise<EncounterComplicationExecution> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para registrar uma complicação.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeComplication(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível registrar a complicação.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const executeHeroPointGrant = useCallback(
    async (
      input: ExecuteEncounterHeroPointGrantInput,
    ): Promise<EncounterHeroPointGrantExecution> => {
      if (!repository || !activeEncounter) {
        throw new Error("Encontro indisponível para conceder Hero Point.");
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeHeroPointGrant(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível conceder o Hero Point.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadNullifyAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error("Encontro indisponível para executar Nulificar.");
    }
    return repository.listNullifyAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeNullifyAttack = useCallback(
    async (
      input: ExecuteEncounterNullifyInput,
    ): Promise<EncounterNullifySummary> => {
      if (!repository || !activeEncounter) {
        throw new Error("Encontro indisponível para executar Nulificar.");
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeNullifyAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar Nulificar.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadNullifyAreaOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error("Encontro indisponível para executar Nulificar em Área.");
    }
    return repository.listNullifyAreaOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeNullifyArea = useCallback(
    async (
      input: ExecuteEncounterNullifyAreaInput,
    ): Promise<EncounterNullifyAreaSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para executar Nulificar em Área.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeNullifyArea(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar Nulificar em Área.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadNullifySimultaneousOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error(
        "Encontro indisponível para executar Nulificar Simultâneo.",
      );
    }
    return repository.listNullifySimultaneousOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeNullifySimultaneous = useCallback(
    async (
      input: ExecuteEncounterNullifySimultaneousInput,
    ): Promise<EncounterNullifySimultaneousSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para executar Nulificar Simultâneo.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeNullifySimultaneous(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar Nulificar Simultâneo.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadAfflictionAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error("Encontro indisponível para executar Aflição.");
    }
    return repository.listAfflictionAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeAfflictionAttack = useCallback(
    async (
      input: ExecuteEncounterAfflictionInput,
    ): Promise<
      | EncounterAfflictionAttackSummary
      | EncounterAfflictionAreaSummary
      | EncounterAfflictionMultiattackSummary
      | EncounterAfflictionSplitSummary
    > => {
      if (!repository || !activeEncounter) {
        throw new Error("Encontro indisponível para executar Aflição.");
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeAfflictionAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar a Aflição.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadWeakenAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error("Encontro indisponível para executar Enfraquecer.");
    }
    return repository.listWeakenAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeWeakenAttack = useCallback(
    async (
      input: ExecuteEncounterWeakenInput,
    ): Promise<
      | EncounterWeakenAttackSummary
      | EncounterWeakenMultiattackSummary
      | EncounterWeakenSplitSummary
    > => {
      if (!repository || !activeEncounter) {
        throw new Error("Encontro indisponível para executar Enfraquecer.");
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeWeakenAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar o ataque de Enfraquecer.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadTeamDamageAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error(
        "Encontro indisponível para executar Team Attack com Dano.",
      );
    }
    return repository.listTeamDamageAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeTeamDamageAttack = useCallback(
    async (
      input: ExecuteEncounterTeamDamageInput,
    ): Promise<EncounterTeamDamageSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para executar Team Attack com Dano.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeTeamDamageAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar o Team Attack com Dano.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadTeamAfflictionAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error(
        "Encontro indisponível para executar Team Attack com Aflição.",
      );
    }
    return repository.listTeamAfflictionAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeTeamAfflictionAttack = useCallback(
    async (
      input: ExecuteEncounterTeamAfflictionInput,
    ): Promise<EncounterTeamAfflictionSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para executar Team Attack com Aflição.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeTeamAfflictionAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar o Team Attack com Aflição.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  const loadTeamWeakenAttackOptions = useCallback(async () => {
    if (!repository || !activeEncounter) {
      throw new Error(
        "Encontro indisponível para executar Team Attack com Enfraquecer.",
      );
    }
    return repository.listTeamWeakenAttackOptions(activeEncounter.id);
  }, [activeEncounter, repository]);

  const executeTeamWeakenAttack = useCallback(
    async (
      input: ExecuteEncounterTeamWeakenInput,
    ): Promise<EncounterTeamWeakenSummary> => {
      if (!repository || !activeEncounter) {
        throw new Error(
          "Encontro indisponível para executar Team Attack com Enfraquecer.",
        );
      }
      setIsApplying(true);
      setError(null);
      try {
        const execution = await repository.executeTeamWeakenAttack(
          activeEncounter.id,
          input,
        );
        setEncounters((current) =>
          current.map((item) =>
            item.id === execution.encounter.id ? execution.encounter : item,
          ),
        );
        return execution.summary;
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : "Não foi possível executar o Team Attack com Enfraquecer.";
        setError(message);
        throw cause instanceof Error ? cause : new Error(message);
      } finally {
        setIsApplying(false);
      }
    },
    [activeEncounter, repository],
  );

  if (isLoading) return <EncounterSkeleton />;

  if (!user) return <EncounterSkeleton />;

  const configureTabletop = (
    <>
      <CreateTabletopForm busy={isCreating} onCreate={createEncounter} />
      {isAdmin && (
        <details className="mt-4 border-t pt-3 text-sm">
          <summary className="cursor-pointer py-2 font-medium">Configuração avançada</summary>
          <div className="pt-2">
            <EncounterConsole users={participantUsers} currentUserId={user.uid}
              error={error} isCreating={isCreating}
              onCreate={(input) => createEncounter({ ...input, tabletop: true })}
              onLoadCharacters={loadEncounterCharacters} />
          </div>
        </details>
      )}
    </>
  );
  if (!activeEncounter) {
    return (
      <section
        data-encounter-workspace="true"
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        aria-labelledby="encounters-empty-title"
      >
        <div className="shrink-0 border-b bg-background px-3 py-2 sm:px-4">
          <PageHeading
            compact
            id="encounters-empty-title"
            title="Mesas"
            description="Mesa de Mutantes & Malfeitores"
            actions={isAdmin && !isLocalMode && (
              <Sheet>
                <SheetTrigger asChild>
                  <Button type="button" variant="outline" className="min-h-11">
                    <Archive aria-hidden="true" /> Arquivo
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" closeLabel="Fechar arquivo" className="w-full overflow-y-auto sm:max-w-lg">
                  <SheetHeader>
                    <SheetTitle>Arquivo de encontros</SheetTitle>
                    <SheetDescription>Consulte os registros de sessões anteriores.</SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-6"><EncounterArchivePanel key={user.uid} user={user} /></div>
                </SheetContent>
              </Sheet>
            )}
          />
        </div>
        <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-slate-950 bg-[linear-gradient(to_right,#24314b_1px,transparent_1px),linear-gradient(to_bottom,#24314b_1px,transparent_1px)] bg-[size:3rem_3rem] p-4">
          <Card className="my-auto w-full max-w-xl shadow-xl">
            <CardContent className="space-y-3 pt-0">
              <Grid3X3 className="size-6 text-primary" aria-hidden="true" />
              <h2 ref={listHeadingRef} tabIndex={-1} className="text-lg font-semibold">
                {encounters.length ? "Escolha uma mesa" : "Você ainda não tem mesas"}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {encounters.length ? "Abra um mapa existente ou crie uma mesa nova." : "Crie um mapa para jogar ou peça ao mestre para compartilhar uma mesa com seu e-mail."}
              </p>
              {activeEncounterId && <p role="status" className="text-sm text-muted-foreground">Essa mesa não está disponível para a sua conta.</p>}
              {encounters.length > 0 && (
                <ul className="grid gap-2" aria-label="Mesas disponíveis">
                  {encounters.map((table) => (
                    <li key={table.id}>
                      <Button type="button" variant="outline" className="h-auto min-h-11 w-full justify-between whitespace-normal text-left"
                        onClick={() => selectMap(table.id)}>
                        <span>{table.title}</span>
                        <span className="text-xs text-muted-foreground">{table.adminId === user.uid ? "Sua mesa" : "Compartilhada"}</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Sheet open={isConfiguring} onOpenChange={(open) => {
                  if (open || !isCreating) setIsConfiguring(open);
                }}>
                  <SheetTrigger asChild>
                    <Button type="button" className="min-h-11">
                      <Plus aria-hidden="true" /> Nova mesa
                    </Button>
                  </SheetTrigger>
                  <SheetContent
                    side="right"
                    closeLabel="Fechar configuração"
                    className="w-full overflow-y-auto sm:max-w-3xl"
                    onCloseAutoFocus={(event) => {
                      if (focusAfterMapChange.current) event.preventDefault();
                    }}
                  >
                    <SheetHeader>
                      <SheetTitle>Nova mesa</SheetTitle>
                      <SheetDescription>Comece pelo mapa. Antes do combate, convide o grupo e adicione as fichas.</SheetDescription>
                    </SheetHeader>
                    <div className="px-4 pb-6">
                      {configureTabletop}
                    </div>
                  </SheetContent>
                </Sheet>
            </CardContent>
          </Card>
        </div>
      </section>
    );
  }
  const canReferee = canManageEncounter(activeEncounter, user.uid, isAdmin);
  const linkedParticipants = Object.values(activeEncounter.state.participants).flatMap((participant) =>
    participant.kind !== "object" && participant.characterId &&
    activeEncounter.session?.participants[participant.id]?.kind === "character"
      ? [{ id: participant.id, label: participant.label, ownerId: getEncounterParticipantUserId(participant) }]
      : [],
  );


  return (
    <>
      <EncounterLiveConsole
        key={activeEncounter.id}
        currentUserId={user.uid}
        encounter={activeEncounter}
        availableMaps={encounters}
        tabletopRoster={activeEncounter.tabletop && repository ? (
          <TabletopRoster encounter={activeEncounter} uid={user.uid} host={canReferee}
            canInvite={!isLocalMode} loadCharacters={loadOwnTabletopCharacters} loadGuests={loadTabletopGuests}
            update={(command) => repository.updateTabletop(activeEncounter.id, command)} />
        ) : undefined}
        sessionManagement={isAdmin && !isLocalMode ? (
          <>
            <EncounterArchivePanel
              key={user.uid}
              user={user}
              encounterId={
                activeEncounter.adminId === user.uid
                  ? activeEncounter.id
                  : undefined
              }
            />
            {activeEncounter.status === "active" &&
              activeEncounter.adminId === user.uid && (
                <EncounterDevicePanel
                  key={"devices-" + activeEncounter.id}
                  encounter={activeEncounter}
                  user={user}
                />
              )}
          </>
        ) : undefined}
        movementAndProtection={(
          <>
            <EncounterProtectionControls
              encounter={activeEncounter}
              userId={user.uid}
              isAdmin={canReferee}
              isApplying={isApplying}
              onApply={applyEvent}
            />
            <EncounterMovementEffectControls
              encounter={activeEncounter}
              userId={user.uid}
              isAdmin={canReferee}
              isApplying={isApplying}
              onApply={applyEvent}
            />
          </>
        )}
        heroPointHistory={!isLocalMode && activeEncounter.session ? (
          <EncounterHeroPointAdjudications
            key={`hero-points:${activeEncounter.id}`}
            encounter={activeEncounter}
            userId={user.uid}
          />
        ) : undefined}
        gmPrepPanel={
          !isLocalMode && activeEncounter.adminId === user.uid ? (
            <EncounterGmPrep
              key={activeEncounter.id}
              encounterId={activeEncounter.id}
              getToken={() => user.getIdToken()}
            />
          ) : undefined
        }
        fortunePanel={
          <EncounterFortuneActions
            encounter={activeEncounter}
            currentUserId={user.uid}
            isAdministrator={canReferee}
            isApplying={isApplying}
            load={loadFortuneOptions}
            execute={applyFortuneCommand}
          />
        }
        luckPanel={
          !isLocalMode ? (
            <div key={activeEncounter.id}>
              <EncounterStandaloneAdventure encounter={activeEncounter} userId={user.uid} getToken={() => user.getIdToken()} />
              {!activeEncounter.state.standaloneAdventure && <EncounterLuck
                encounter={activeEncounter}
                userId={user.uid}
                getToken={() => user.getIdToken()}
              />}
            </div>
          ) : undefined
        }
        counteringPanel={
          !isLocalMode && activeEncounter.state.started ? (
            <EncounterCounteringAction
              key={activeEncounter.id}
              encounter={activeEncounter}
              currentUserId={user.uid}
              getToken={() => user.getIdToken()}
            />
          ) : undefined
        }
        error={error}
        isAdministrator={canReferee}
        isApplying={isApplying}
        isDuplicating={isDuplicating}
        onApplyEvent={async (event) => {
          await applyEvent(event);
        }}
        onApplyEventWithResult={applyEvent}
        onInterpose={
          repository
            ? async (command) => {
                const updated = await repository.applyInterposeCommand(
                  activeEncounter.id,
                  command,
                );
                setEncounters((current) =>
                  current.map((item) =>
                    item.id === updated.id ? updated : item,
                  ),
                );
              }
            : undefined
        }
        dynamicArrayHandlers={
          repository
            ? {
                load: () =>
                  repository.listDynamicArrayOptions(activeEncounter.id),
                save: async (input) => {
                  const updated = await repository.allocateDynamicArray(
                    activeEncounter.id,
                    input,
                  );
                  setEncounters((current) =>
                    current.map((item) =>
                      item.id === updated.id ? updated : item,
                    ),
                  );
                },
              }
            : undefined
        }
        sensoryPanel={repository ? <EncounterSensoryPanel
          key={activeEncounter.id + ":" + user.uid} encounter={activeEncounter} repository={repository} userId={user.uid}
        /> : undefined}
        onLoadPersonalPowerOptions={loadPersonalPowerOptions}
        onLoadObjectPowerOptions={loadObjectPowerOptions}
        onLoadDamageAttackOptions={loadDamageAttackOptions}
        onExecuteDamageAttack={executeDamageAttack}
        onLoadCureOptions={loadCureOptions}
        onExecuteCure={executeCure}
        onLoadNaturalDamageRecoveryOptions={loadNaturalDamageRecoveryOptions}
        onExecuteNaturalDamageRecovery={executeNaturalDamageRecovery}
        assessmentPanel={
          !isLocalMode && activeEncounter.session && activeEncounter.state.started && (
            <EncounterAssessment
              key={`${activeEncounter.id}:${user.uid}:${activeEncounter.adminId}`}
              encounterId={activeEncounter.id}
              viewerId={user.uid}
              canReview={activeEncounter.adminId === user.uid}
              activeParticipantId={activeEncounter.state.activeParticipantId}
              active={activeEncounter.status === "active"}
              version={activeEncounter.version}
              participants={linkedParticipants}
            />
          )
        }
        informationPanel={
          !isLocalMode && activeEncounter.session && activeEncounter.adminId === user.uid &&
          activeEncounter.status === "active" && (
            <EncounterInformationOpportunity
              key={`${activeEncounter.id}:${user.uid}:information`}
              encounterId={activeEncounter.id}
              version={activeEncounter.version}
              participants={linkedParticipants}
              onVersion={(version) => setEncounters((current) => current.map((entry) =>
                entry.id === activeEncounter.id && entry.version === version - 1 ? { ...entry, version } : entry))}
            />
          )
        }
        linkedOffensePanel={
          !isLocalMode && activeEncounter.session && activeEncounter.status === "active" &&
          getActiveEncounterParticipantIdForUser(activeEncounter.state, user.uid) && (
            <EncounterLinkedOffense
              key={`${activeEncounter.id}:${activeEncounter.state.activeParticipantId}:linked`}
              encounterId={activeEncounter.id} version={activeEncounter.version}
              onUpdate={(updated) => setEncounters((current) => current.map((entry) =>
                entry.id === updated.id && entry.version < updated.version ? updated : entry))}
            />
          )
        }
        inventionPanel={
          !isLocalMode && activeEncounter.session && (
            <EncounterInvention
              key={`${activeEncounter.id}:${user.uid}:${activeEncounter.adminId}`}
              encounterId={activeEncounter.id}
              viewerId={user.uid}
              canReview={activeEncounter.adminId === user.uid}
              active={activeEncounter.status === "active"}
              started={activeEncounter.state.started}
              round={activeEncounter.state.round}
              version={activeEncounter.version}
              participants={linkedParticipants}
            />
          )
        }
        complicationProposals={
          activeEncounter.session && (
            <EncounterComplicationProposals
              key={`${activeEncounter.id}:${user.uid}`}
              load={loadComplicationProposals}
              apply={applyComplicationProposal}
            />
          )
        }
        onLoadComplicationOptions={loadComplicationOptions}
        onExecuteDemoralize={executeDemoralize}
        onExecuteComplication={executeComplication}
        onExecuteHeroPointGrant={executeHeroPointGrant}
        onLoadNullifyAttackOptions={loadNullifyAttackOptions}
        onExecuteNullifyAttack={executeNullifyAttack}
        onLoadNullifyAreaOptions={loadNullifyAreaOptions}
        onExecuteNullifyArea={executeNullifyArea}
        onLoadNullifySimultaneousOptions={loadNullifySimultaneousOptions}
        onExecuteNullifySimultaneous={executeNullifySimultaneous}
        onLoadAfflictionAttackOptions={loadAfflictionAttackOptions}
        onExecuteAfflictionAttack={executeAfflictionAttack}
        onLoadWeakenAttackOptions={loadWeakenAttackOptions}
        onExecuteWeakenAttack={executeWeakenAttack}
        onLoadTeamDamageAttackOptions={loadTeamDamageAttackOptions}
        onExecuteTeamDamageAttack={executeTeamDamageAttack}
        onLoadTeamAfflictionAttackOptions={loadTeamAfflictionAttackOptions}
        onExecuteTeamAfflictionAttack={executeTeamAfflictionAttack}
        onLoadTeamWeakenAttackOptions={loadTeamWeakenAttackOptions}
        onExecuteTeamWeakenAttack={executeTeamWeakenAttack}
        mapsButtonRef={mapsButtonRef}
        onSelectMap={selectMap}
        onViewTableList={viewTableList}
        onDuplicateMap={canReferee ? duplicateEncounter : undefined}
        onConfigureAnother={() => setIsConfiguring(true)}
      />

        <Sheet
          open={isConfiguring}
          onOpenChange={(open) => {
            if (!open && !isCreating) setIsConfiguring(false);
          }}
        >
          <SheetContent
            side="right"
            closeLabel="Fechar configuração"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              // Prefer the newly mounted map's trigger after creating a map.
              if (!focusAfterMapChange.current) mapsButtonRef.current?.focus();
            }}
            className="w-full overflow-y-auto sm:max-w-3xl"
          >
            <SheetHeader>
              <SheetTitle>Nova mesa</SheetTitle>
              <SheetDescription>
                O mapa atual permanece disponível. A nova mesa começa separada.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">
              {configureTabletop}
            </div>
          </SheetContent>
        </Sheet>
    </>
  );
}
