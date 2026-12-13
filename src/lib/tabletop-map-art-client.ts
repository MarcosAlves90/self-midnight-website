"use client";
import { getAuth } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import type { MapArtCommand } from "./tabletop-map-art";

export async function watchMapArt<T>(
  encounterId: string,
  id: "pointer" | "image" | "drawing" | "text" | "drag",
  update: (value: T | undefined) => void,
  fail: (error: unknown) => void,
  cacheOnly?: () => void,
) {
  const { db } = await import("./firebase");
  return onSnapshot(doc(db, "encounters", encounterId, "mapArt", id), { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache) { cacheOnly?.(); return; }
      if (id !== "text" || !snapshot.metadata.hasPendingWrites) update(snapshot.data() as T | undefined);
    }, fail);
}

export async function requestMapArt(
  encounterId: string,
  input: File | MapArtCommand | string,
  signal?: AbortSignal,
) {
  const token = await getAuth().currentUser?.getIdToken();
  if (!token) throw new Error("Sessão inválida.");
  const endpoint = "/api/encounters/" + encodeURIComponent(encounterId) + "/map-art";
  const isFile = input instanceof File;
  const response = typeof input === "string"
    ? await fetch(endpoint + "?id=" + encodeURIComponent(input), {
        signal, cache: "no-store", headers: { Authorization: "Bearer " + token },
      })
    : await fetch(endpoint, {
        method: "POST", signal,
        headers: { Authorization: "Bearer " + token, "Content-Type": isFile ? input.type : "application/json" },
        body: isFile ? input : JSON.stringify(input),
      });
  if (!response.ok) {
    const error = await response.json().catch(() => undefined);
    throw new Error(error?.message ?? "Não foi possível atualizar as ferramentas do mapa.");
  }
  return response;
}
