import { planAlternateEquipmentChange } from "@/modules/character-assets/domain/alternate-equipment";
import type { EquipmentGroupWrite } from "@/lib/inventory-item-write";
import { useSyncExternalStore } from "react";
import { parseCanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { planCanonicalAssetEdit } from "@/modules/character-assets/domain/plan-canonical-asset-edit";
import type { CharacterDocument } from "@/lib/types/character";
import type { InventoryItemMediaMap } from "@/lib/inventory-media-reference";
import type { InventoryItemWriteRequest } from "@/lib/inventory-item-client";

if (location.hostname !== "127.0.0.1") throw Error("Loopback fixture only.");
const query = new URLSearchParams(location.search);
const room = query.get("room");
if (!room || !/^[a-f0-9-]{36}$/.test(room))
  throw Error("Choose a disposable fixture room.");
const key = "inventory-browser-555:" + room;
const user = {
  uid:
    query.get("role") === "admin"
      ? "synthetic-administrator"
      : "synthetic-owner",
  getIdToken: async () => "synthetic-inventory-browser-token",
};
type Stored = {
  assets: CharacterDocument["assets"];
  photos: InventoryItemMediaMap;
  powers?: CharacterDocument["powers"];
  version: number;
  serial: number;
};
const uid = "synthetic-owner";
const pricing = query.get("pricing") === "1";
const authoring = query.get("authoring") === "1";
const alternateGroups = query.get("alternate") === "1";
const workshop = query.get("workshop") === "1";
const browse = query.get("browse") === "1";
const showBudget = query.get("gear") === "1" || alternateGroups;
const syntheticAdvantages = [{ id: "synthetic-equipment", advantageId: "equipamento", ranks: 5 }];
const power: CharacterDocument["powers"][number] = {
  id: "barreira", name: "Barreira sintética", rank: 5, descriptors: [],
  effects: [{ id: "protecao", name: "Proteção", description: "", category: "defesa",
    action: "nenhuma", range: "pessoal", duration: "permanente", baseCost: 1 }],
  modifiers: [{ id: "rem", modifierId: "removivel", modifier: {
    id: "removivel", name: "Removível", description: "", type: "falha", costPerRank: -1,
  } }],
};
const legacyVehicle = query.get("vehicleLegacy") === "1";
const registeredVehicle = query.get("registeredVehicle") === "1";
const legacyPhotoId = "midnight-blue/account-media/11111111-2222-4333-8abc-000000000604";
const initial: Stored = {
  assets: query.get("fundedGroup") === "1" ? [
    { id: "funded", name: "Carro da campanha", kind: "equipment", pointCost: 10,
      campaignVehicleCostShare: { campaignId: "group-fixture", vehicleAssetId: "funded",
        groupAssetIds: ["funded", "funded-alt"], contributionPoints: 4, canonicalEquipmentCost: 11 } },
    { id: "funded-alt", name: "Alternativa da campanha", kind: "equipment", pointCost: 1,
      alternateVehicle: { baseVehicleAssetId: "funded", fullPointCost: 10 } },
    { id: "contribution", name: "Contribuição da ficha", kind: "equipment", pointCost: 3,
      campaignVehicleContribution: { campaignId: "other-fixture", vehicleAssetId: "other",
        groupAssetIds: ["other"], contributionPoints: 3, canonicalEquipmentCost: 11 } },
  ] : browse ? [
    { id: "legacy", name: "Anotação narrativa", kind: "equipment", pointCost: 0,
      notes: "Objeto descritivo de teste" },
    { id: "manual", name: "Kit médico manual", kind: "equipment", pointCost: 2, descriptors: ["Socorro"],
      imageUrl: location.origin + "/fixture-broken-image/" + legacyPhotoId + ".jpg" },
    { id: "vehicle", name: "Carro de teste", kind: "equipment", pointCost: 8,
      profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: 7 }],
        construction: { version: 1, movementBilling: "alternate", features: [] } } },
    { id: "hq", name: "Quartel-general de teste", kind: "equipment", pointCost: 5,
      profile: { kind: "headquarters", size: "small", toughness: 6, features: ["Laboratório"] } },
    { id: "device", name: "Dispositivo sintético", kind: "device", pointCost: 7, linkedPowerIds: [power.id] },
    ...(query.get("gearLifecycle") === "1" ? [
      { id: "new-device", name: "Dispositivo adquirido depois", kind: "device" as const, pointCost: 2,
        linkedPowerIds: ["new-power"] },
    ] : []),
    { id: "long", name: "InventárioSintéticoComNomeLongoParaTestarATolerânciaDoLayoutEmCelularesEstreitos",
      kind: "equipment", pointCost: 0 },
  ] : registeredVehicle ? [
    { id: "fixture-registered-vehicle", name: "Veículo registrado fictício",
      kind: "equipment", pointCost: 7,
      profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: 7 }],
        construction: { version: 1, movementBilling: "alternate", features: [] } },
      campaignVehicleCostShare: { campaignId: "fixture-campaign", vehicleAssetId: "fixture-registered-vehicle",
        groupAssetIds: ["fixture-registered-vehicle"], canonicalEquipmentCost: 7, contributionPoints: 5 } },
    { id: "fixture-private-vehicle", name: "Veículo particular fictício", kind: "equipment", pointCost: 5,
      profile: { kind: "vehicle", size: "medium", strength: 0, toughness: 5, defense: 0,
        speed: [{ mode: "ground", effectId: "velocidade", rank: 5 }] } },
  ] : legacyVehicle ? [{ id: "legacy-amphibian", name: "Carro Anfíbio Antigo",
    kind: "equipment", pointCost: 10,
    profile: { kind: "vehicle", size: "medium", defense: 0, toughness: 5, strength: 0,
      speed: [{ mode: "ground", effectId: "Speed", rank: 5 }, { mode: "water", effectId: "Swimming", rank: 2 }],
      features: ["Remote Control", "Detalhe descritivo fictício"],
    },
  }] : alternateGroups ? [
    { id: "guard", name: "Escudo de treino", kind: "equipment", pointCost: 8,
      profile: { kind: "armor", category: "shield", activeDefenseBonus: 4 } },
    { id: "cast", name: "Modo de treino", kind: "equipment", pointCost: 6,
      profile: { kind: "weapon", category: "ranged", effect: { effectId: "dano", rank: 3 }, criticalRange: 20 } },
    { id: "cover", name: "Proteção de treino", kind: "equipment", pointCost: 4,
      profile: { kind: "armor", category: "archaic", protectionRank: 4 } },
  ] : pricing ? [{ id: "device", name: "Dispositivo sintético", kind: "device",
    pointCost: 7, linkedPowerIds: [power.id] }] : [],
  photos: browse ? { manual: {
    imageUrl: location.origin + "/fixture-broken-image/" + legacyPhotoId + ".jpg",
    publicId: legacyPhotoId,
  } } : legacyVehicle ? { "legacy-amphibian": {
    imageUrl: location.origin + "/fixture-image/" + legacyPhotoId + ".jpg",
    publicId: legacyPhotoId,
  } } : {},
  version: 1,
  serial: 0,
};
let board: Stored = JSON.parse(
  localStorage.getItem(key) ?? JSON.stringify(initial),
);
type FixtureCharacter = Pick<
  CharacterDocument,
  "id" | "userId" | "version" | "assets" | "powers" | "updatedAt" | "advantages"
  | "skills" | "identity" | "status"
>;
const doc = (): FixtureCharacter => ({
  id: "synthetic-inventory",
  userId: uid,
  version: board.version,
  assets: board.assets,
  powers: board.powers ?? (pricing || browse ? [power, ...(query.get("gearLifecycle") === "1"
    ? [{ ...power, id: "new-power", name: "Poder mais recente" }] : [])] : []),
  advantages: browse || query.get("entities") === "1" ? [
    { id: "companion-link", advantageId: "capanga", ranks: 3, companionCharacterId: "assistant-sheet" },
    { id: "sidekick-link", advantageId: "sidekick", ranks: 2 },
    ...(browse ? syntheticAdvantages : []),
  ] : workshop ? [{ id: "workshop-advantage", advantageId: "inventor", ranks: 1 }]
    : showBudget ? syntheticAdvantages : [],
  skills: [],
  identity: { name: "Aurora", heroName: "Aurora" } as CharacterDocument["identity"],
  status: { powerLevel: 10, extraPoints: 0 },
  updatedAt: new Date(0),
});
let character = doc();
let sheetReady = query.get("browseLoading") !== "1";
const listeners = new Set<() => void>();
const setSelectedCharacter = (data: FixtureCharacter) => {
  character = data;
  listeners.forEach((callback) => callback());
};
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
};
export const useAuth = () => ({ user });
export const getClientAuth = () => ({ currentUser: user });
export const useCharacter = () => ({
  selectedCharacter: useSyncExternalStore(subscribe, () => character),
  setSelectedCharacter,
});
export const useCharacterSheet = () => ({
  isReady: useSyncExternalStore(subscribe, () => sheetReady),
  isSyncing: false,
  buildReport: undefined,
});
export const useOptionalCharacterSheet = () => undefined;
export const assertAccountNotUnderErasure = async () => undefined;

const pending = new Map<string, string>();
const realFetch = window.fetch.bind(window);
const up = "/api/upload";
const api = "/api/inventory/synthetic-inventory";
const trace = {
  uploads: 0,
  writes: 0,
  previewReads: 0,
  libraryWrites: 0,
  linkedPowerIds: [] as string[],
  failNextAttachment: false,
  failNextRevision: false,
  finishLoading: () => {
    sheetReady = true;
    listeners.forEach((notify) => notify());
  },
  statuses: [] as number[],
  canonicalQuotes: [] as Array<{ unit: string; points: number }>,
  groupQuotes: [] as Array<{ previousPoints: number; nextPoints: number }>,
};
declare global {
  interface Window {
    inventoryFixture: typeof trace;
  }
}
window.inventoryFixture = trace;
const failUnexpectedLibraryWrite = async () => {
  trace.libraryWrites++;
  throw Error("Inventory draft must not write a library entry or power cover.");
};
export const PowerService = {
  savePowerToLibrary: failUnexpectedLibraryWrite,
  uploadPowerCover: failUnexpectedLibraryWrite,
  rollbackImage: failUnexpectedLibraryWrite,
};
const persist = () => localStorage.setItem(key, JSON.stringify(board));
const snapshot = () => ({
  newVersion: board.version,
  inventoryItemMedia: board.photos,
});
window.fetch = async (input, init) => {
  const path = new URL(
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url,
    location.href,
  ).pathname;
  if (path !== up && path !== api) return realFetch(input, init);
  const method = init?.method ?? "GET";
  if (path === up && method === "POST") {
    trace.uploads++;
    if (user.uid !== uid) throw Error("Admin UI should never start an upload.");
    const body = JSON.parse(String(init?.body));
    if (
      !body.image.startsWith("data:image/jpeg;base64,") ||
      body.folder !== "midnight-blue/inventory"
    )
      throw Error("Unexpected fixture upload.");
    const public_id =
      "midnight-blue/account-media/11111111-2222-4333-8abc-" +
      String(++board.serial).padStart(12, "0");
    const secure_url = location.origin + "/fixture-image/" + public_id + ".jpg";
    pending.set(public_id, secure_url);
    persist();
    return Response.json({ ok: true, result: { public_id, secure_url } });
  }
  if (path === api && method === "GET") {
    trace.previewReads++;
    return Response.json(snapshot());
  }
  if (path === api && method === "POST") {
    trace.writes++;
    const { baseVersion, mutation, groupEdit } = JSON.parse(String(init?.body)) as {
      baseVersion: number; mutation: InventoryItemWriteRequest; groupEdit?: EquipmentGroupWrite;
    };
    if (groupEdit && alternateGroups) {
      if (user.uid !== uid || baseVersion !== board.version)
        return Response.json({ error: "Ficha indisponível." }, { status: 409 });
      const plan = planAlternateEquipmentChange(board.assets ?? [], groupEdit.selection);
      if (plan.status !== "ready" || plan.previousPoints !== groupEdit.expected.previousPoints ||
          plan.nextPoints !== groupEdit.expected.nextPoints)
        return Response.json({ error: "Prévia do grupo inválida." }, { status: 409 });
      board = { ...board, version: board.version + 1, assets: [...plan.assets] };
      trace.groupQuotes.push(groupEdit.expected);
      persist();
      return Response.json({ ...snapshot(), committedVersion: board.version });
    }
    if (trace.failNextRevision) {
      trace.failNextRevision = false;
      trace.statuses.push(409);
      return Response.json({ error: "A ficha mudou. Confira o rascunho antes de tentar novamente." }, { status: 409 });
    }
    if (trace.failNextAttachment && mutation.managedUploadId) {
      trace.failNextAttachment = false;
      trace.statuses.push(409);
      return Response.json(
        {
          code: "cover-conflict",
          error:
            "Não foi possível vincular a imagem. Selecione o arquivo novamente ou mantenha a imagem atual.",
        },
        { status: 409 },
      );
    }
    if (baseVersion !== board.version || !mutation.item)
      throw Error("Unexpected fixture write.");
    const { item, itemId, managedUploadId, keepManaged } = mutation;
    const assets = board.assets ?? [];
    const canonical = mutation.canonical;
    let powers = board.powers ?? (pricing || browse ? [power] : []);
    let next = assets.some((a) => a.id === itemId)
      ? assets.map((a) => (a.id === itemId ? item : a))
      : [...assets, item];
    if (canonical) {
      if (authoring) {
        const draft = canonical.powerChange && parseCanonicalPowerSelection(canonical.powerChange.power);
        if (canonical.powerChange && !draft) throw Error("Invalid synthetic power selection.");
        const plan = planCanonicalAssetEdit({
          assets, powers, powerLevel: 10, extraPoints: 0, attributes: [], skills: [],
          advantages: syntheticAdvantages,
          defenses: { aparar: 0, esquiva: 0, resistencia: 0, fortitude: 0, vontade: 0 },
        }, item, canonical.quote, draft ? { type: "add", power: draft } : undefined);
        if (plan.status !== "ready") throw Error("The synthetic authored quote failed: " + plan.reason);
        powers = plan.powers;
        next = plan.assets;
        trace.linkedPowerIds = [...(plan.asset.linkedPowerIds ?? [])];
      } else if (!pricing || canonical.quote.unit !== "PP" ||
          canonical.quote.points !== 4 || item.pointCost !== 4) {
        throw Error("The preview and submitted quote must agree.");
      }
      trace.canonicalQuotes.push(canonical.quote);
    }
    board = { ...board, version: board.version + 1, powers, assets: next };
    if (!keepManaged) delete board.photos[itemId];
    if (managedUploadId) {
      const imageUrl = pending.get(managedUploadId);
      if (!imageUrl) throw Error("Fixture cover not uploaded.");
      board.photos[itemId] = { imageUrl, publicId: managedUploadId };
      pending.delete(managedUploadId);
    }
    persist();
    trace.statuses.push(200);
    return Response.json(snapshot());
  }
  throw Error("Unexpected inventory fixture method " + method);
};
