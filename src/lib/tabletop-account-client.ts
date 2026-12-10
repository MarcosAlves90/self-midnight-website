"use client";
import { getAuth } from "firebase/auth";
import type { TabletopAccount, TabletopAccountDirectory, TabletopAccountSheet, TabletopAccountSheetView } from "./tabletop-account-contract";

async function request<T>(encounterId: string, payload: Record<string, string>): Promise<T> {
  const token = await getAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Usuário não autenticado.");
  const response = await fetch("/api/encounters/" + encodeURIComponent(encounterId) + "/tabletop/accounts", {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? "Não foi possível consultar a conta.");
  return data as T;
}

export function listTabletopAccounts(encounterId: string, query: string, cursor?: string) {
  return request<TabletopAccountDirectory>(encounterId, { action: "directory", query, ...(cursor ? { cursor } : {}) });
}

export async function findTabletopAccount(encounterId: string, email: string) {
  return (await request<{ account: TabletopAccount }>(encounterId, { action: "find", email })).account;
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
