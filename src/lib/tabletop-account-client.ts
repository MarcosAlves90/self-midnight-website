"use client";
import { getAuth } from "firebase/auth";
import type { TabletopAccountDirectory, TabletopAccountSheet, TabletopAccountSheetView, TabletopSheetCatalog } from "./tabletop-account-contract";

async function request<T>(encounterId: string, payload: Record<string, string | number>, signal?: AbortSignal): Promise<T> {
  const token = await getAuth().currentUser?.getIdToken();
  signal?.throwIfAborted();
  if (!token) throw new Error("Usuário não autenticado.");
  const response = await fetch("/api/encounters/" + encodeURIComponent(encounterId) + "/tabletop/accounts", {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(payload), signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? "Não foi possível consultar a conta.");
  return data as T;
}

export function listTabletopAccounts(encounterId: string, query: string, cursor?: string) {
  return request<TabletopAccountDirectory>(encounterId, { action: "directory", query, ...(cursor ? { cursor } : {}) });
}

export function listTabletopInviteCandidates(encounterId: string, query: string, cursor?: string) {
  return request<TabletopAccountDirectory>(encounterId, { action: "invite-directory", query, ...(cursor ? { cursor } : {}) });
}
export function listTabletopSheetCatalog(encounterId: string, query: string, cursor?: string, signal?: AbortSignal) {
  return request<TabletopSheetCatalog>(encounterId, { action: "piece-catalog", query, ...(cursor ? { cursor } : {}) }, signal);
}

export async function listTabletopAccountSheets(encounterId: string, userId: string) {
  return (await request<{ sheets: TabletopAccountSheet[] }>(encounterId, { action: "sheets", userId })).sheets;
}
export async function openTabletopAccountSheet(encounterId: string, userId: string, characterId: string) {
  return (await request<{ sheet: TabletopAccountSheetView }>(encounterId, { action: "sheet", userId, characterId })).sheet;
}
export async function addTabletopAccount(encounterId: string, userId: string) {
  return (await request<{ added: boolean }>(encounterId, { action: "add", userId })).added;
}

export async function resolveTabletopGmHeroRecoverySheet(encounterId: string, participantId: string, expectedVersion: number, signal: AbortSignal) {
  return (await request<{ participantId: string | null }>(encounterId,
    { action: "gm-hero-recovery-sheet", participantId, expectedVersion }, signal)).participantId;
}

export async function resolveTabletopGmAlternateVehicleSheet(encounterId: string, participantId: string, expectedVersion: number, signal: AbortSignal) {
  return (await request<{ participantId: string | null }>(encounterId,
    { action: "gm-alternate-vehicle-sheet", participantId, expectedVersion }, signal)).participantId;
}

export async function resolveTabletopGmFatigueSheet(encounterId: string, participantId: string, expectedVersion: number, signal: AbortSignal) {
  return (await request<{ participantId: string | null }>(encounterId,
    { action: "gm-fatigue-sheet", participantId, expectedVersion }, signal)).participantId;
}

export async function resolveTabletopGmSheetPerspective(encounterId: string, participantId: string, expectedVersion: number, signal: AbortSignal) {
  return (await request<{ participantId: string | null }>(encounterId,
    { action: "gm-sheet-perspective", participantId, expectedVersion }, signal)).participantId;
}

export async function resolveTabletopGmActiveSheet(encounterId: string, expectedVersion: number, signal: AbortSignal) {
  return (await request<{ participantId: string | null }>(encounterId, { action: "gm-active-sheet", expectedVersion }, signal)).participantId;
}

export async function resolveTabletopGmReactionSheets(encounterId: string, expectedVersion: number, signal: AbortSignal) {
  type Actors = Awaited<ReturnType<typeof import("@/modules/encounter-state/application/tabletop-reaction-scope").getTabletopReactionWindowActors>>;
  return (await request<{ actors: Actors }>(encounterId, { action: "gm-reaction-sheets", expectedVersion }, signal)).actors;
}

export async function resolveTabletopGmInterposeSheets(encounterId: string, expectedVersion: number, windowId: string, signal: AbortSignal) {
  return (await request<{ participantIds: string[] }>(encounterId, { action: "gm-interpose-sheets", expectedVersion, windowId }, signal)).participantIds;
}
