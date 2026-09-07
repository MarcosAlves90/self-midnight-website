"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import type { UserProfile } from "@/services/user-service";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import { isLocalMode } from "@/lib/runtime-mode";
import type { EncounterEvent } from "@/modules/encounter-state";
import { LazyEncounterRepository } from "@/services/repository/lazy-encounter-repo";
import type {
  CreateEncounterInput,
  EncounterDocument,
} from "@/services/repository/encounter-repo";
import { Card, CardContent } from "@/components/ui/card";
import { EncounterConsole } from "./encounter-console";
import { EncounterLiveConsole } from "./encounter-live-console";
import { EncounterSkeleton } from "./encounter-skeleton";

function localUserProfile(user: User): UserProfile {
  return {
    id: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    updatedAt: new Date(),
  };
}

export function EncounterPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { users, fetchUsers, isLoadingUsers } = useAdmin();
  const [encounters, setEncounters] = useState<EncounterDocument[]>([]);
  const [subscriptionStatus, setSubscriptionStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isConfiguring, setIsConfiguring] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const requestedUsers = useRef(false);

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
      isLocalMode ||
      requestedUsers.current ||
      users.length > 0 ||
      isLoadingUsers
    ) {
      return;
    }
    requestedUsers.current = true;
    void fetchUsers();
  }, [fetchUsers, isAdmin, isLoadingUsers, users.length]);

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

  const activeEncounter = encounters[0];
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
      const created = await repository.createEncounter(input);
      setEncounters((current) => [
        created,
        ...current.filter((item) => item.id !== created.id),
      ]);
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

  const applyEvent = async (event: EncounterEvent) => {
    if (!repository || !activeEncounter) return;
    setIsApplying(true);
    setError(null);
    try {
      const updated = await repository.applyEvent(activeEncounter.id, event);
      setEncounters((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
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

  if (isLoading) return <EncounterSkeleton />;

  if (!user) return <EncounterSkeleton />;

  if (!isAdmin && !activeEncounter) {
    return (
      <Card>
        <CardContent className="space-y-2 p-6">
          <h1 className="text-lg font-semibold">Nenhum encontro publicado</h1>
          <p className="text-sm text-muted-foreground">
            Quando um administrador incluir sua conta em uma sessão, ela
            aparecerá aqui automaticamente.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (isAdmin && (isConfiguring || !activeEncounter)) {
    return (
      <EncounterConsole
        users={participantUsers}
        currentUserId={user.uid}
        error={error}
        isCreating={isCreating}
        onCreate={createEncounter}
      />
    );
  }

  if (!activeEncounter) return <EncounterSkeleton />;

  return (
    <EncounterLiveConsole
      currentUserId={user.uid}
      encounter={activeEncounter}
      error={error}
      isAdministrator={isAdmin}
      isApplying={isApplying}
      onApplyEvent={applyEvent}
      onConfigureAnother={isAdmin ? () => setIsConfiguring(true) : undefined}
    />
  );
}
