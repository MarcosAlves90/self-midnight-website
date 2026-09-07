"use client";

import {
  collection,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { db } from "@/lib/firebase";
import type { EncounterEvent } from "@/modules/encounter-state";
import {
  type CreateEncounterInput,
  type EncounterDocument,
  type EncounterRepository,
  type EncounterUnsubscribe,
} from "./encounter-repo";

const ENCOUNTERS_COLLECTION = "encounters";

function mapDocument(
  id: string,
  data: Record<string, unknown>,
): EncounterDocument {
  const createdAt = data.createdAt;
  const updatedAt = data.updatedAt;
  return {
    id,
    adminId: String(data.adminId ?? ""),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value): value is string => typeof value === "string",
        )
      : [],
    state: data.state as EncounterDocument["state"],
    status: data.status === "ended" ? "ended" : "active",
    version: Number(data.version ?? 1),
    createdAt:
      createdAt && typeof createdAt === "object" && "toDate" in createdAt
        ? (createdAt as { toDate: () => Date }).toDate()
        : new Date(String(createdAt ?? Date.now())),
    updatedAt:
      updatedAt && typeof updatedAt === "object" && "toDate" in updatedAt
        ? (updatedAt as { toDate: () => Date }).toDate()
        : new Date(String(updatedAt ?? Date.now())),
  };
}

function mapResponse(value: unknown): EncounterDocument {
  if (!value || typeof value !== "object") {
    throw new Error("resposta de encontro inválida");
  }
  const document = value as Record<string, unknown>;
  return mapDocument(String(document.id ?? ""), document);
}

export class FirebaseEncounterRepository implements EncounterRepository {
  constructor(
    public readonly userId: string,
    public readonly isAdministrator: boolean,
  ) {}

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const token = await getAuth().currentUser?.getIdToken();
    if (!token) throw new Error("Usuário não autenticado");

    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
    const body = (await response.json()) as {
      encounter?: unknown;
      message?: string;
    };
    if (!response.ok) {
      throw new Error(body.message || "Falha ao atualizar o encontro");
    }
    return body as T;
  }

  async createEncounter(
    input: CreateEncounterInput,
  ): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>("/api/encounters", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return mapResponse(body.encounter);
  }

  onAvailableEncounters(
    callback: (encounters: EncounterDocument[]) => void,
    onError?: (error: Error) => void,
  ): EncounterUnsubscribe {
    const encounters = collection(db, ENCOUNTERS_COLLECTION);
    const constraints = this.isAdministrator
      ? [where("adminId", "==", this.userId)]
      : [where("participantUserIds", "array-contains", this.userId)];

    const unsubscribe: Unsubscribe = onSnapshot(
      query(encounters, ...constraints),
      (snapshot) => {
        const documents = snapshot.docs
          .map((document) => mapDocument(document.id, document.data()))
          .filter((document) => document.status === "active")
          .sort(
            (left, right) =>
              right.updatedAt.getTime() - left.updatedAt.getTime(),
          );
        callback(documents);
      },
      (cause) => onError?.(cause as Error),
    );

    return unsubscribe;
  }

  async applyEvent(
    encounterId: string,
    event: EncounterEvent,
  ): Promise<EncounterDocument> {
    const body = await this.request<{ encounter: unknown }>(
      `/api/encounters/${encodeURIComponent(encounterId)}/events`,
      {
        method: "POST",
        body: JSON.stringify({ event }),
      },
    );
    return mapResponse(body.encounter);
  }
}
