"use client";

import {
  HQ_CONSTRUCTION_ISSUES, quoteHeadquartersConstruction,
} from "@/modules/character-assets/domain/headquarters-construction";

import { HeadquartersProfileFields } from "./inventory-headquarters-fields";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect } from "@/components/ui/native-select";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BookOpen,
  Building2,
  CarFront,
  Cpu,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InventoryImage,
  InventoryImageFields,
  readInventoryView,
  subscribeInventoryView,
  setInventoryView,
  type ImageDraft,
  type InventoryView,
  cleanupInventoryMedia,
  emptyImageDraft,
  resolveInventoryImage,
} from "./inventory-media";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAlternateEquipmentCharges } from "@/modules/character-assets/domain/alternate-equipment";
import { createAssetFromCatalog, parseEquipmentCatalogSource, readEquipmentCatalogEntry, type EquipmentCatalogEntry } from "@/modules/character-assets/domain/equipment-catalog";
import { InventoryEquipmentCatalog } from "./inventory-equipment-catalog";
import { InventoryEntityLinks } from "./inventory-entity-links";
import { InventoryInventionWorkshop } from "./inventory-invention-workshop";
import { InventorySceneContext } from "./inventory-scene-context";
import { InventoryEquipmentGroups } from "./inventory-equipment-groups";
import type { EquipmentGroupWrite } from "@/lib/inventory-item-write";
import { InventoryHeading } from "./inventory-heading";
import { browseInventoryItems, inventoryCampaignCharges, ITEM_FILTERS, readItemFilter, type InventoryCampaignCharge, type InventoryItemFilter, type InventorySection } from "./inventory-browse";
import { InventoryCostDetails } from "./inventory-cost-details";
import { Textarea } from "@/components/ui/textarea";
import { CustomDescriptorsProvider } from "@/contexts/CustomDescriptorsContext";
import { InventoryDraftPowerEditor } from "./inventory-draft-power-editor";
import type { Power } from "@/modules/powers/domain/types";
import { parseCanonicalPowerSelection, selectInventoryPower, selectInventoryProtectionComponent, type CanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { planCanonicalAssetEdit } from "@/modules/character-assets/domain/plan-canonical-asset-edit";
import { useCharacterSheet } from "@/contexts/CharacterSheetContext";
import { useCharacter } from "@/contexts/CharacterContext";
import { isLocalMode } from "@/lib/runtime-mode";
import {
  InventoryItemRequestError,
  readInventoryItemImages,
  requestInventoryItemWrite,
  requestEquipmentGroupWrite,
} from "@/lib/inventory-item-client";
import {
  externalInventoryImageUrl,
  type InventoryItemMediaMap,
} from "@/lib/inventory-media-reference";
import { deriveCanonicalAssetPrice, diagnoseInventoryPrices, type AssetPricingDiagnosis } from "@/modules/character-assets/domain/canonical-asset-pricing";
import type { InventoryItemWriteRequest } from "@/lib/inventory-item-client";
import { useAuth } from "@/contexts/AuthContext";
import {
  previewLegacyVehicleConstruction, quoteVehicleConstruction, VEHICLE_CONSTRUCTION_FEATURES,
  VEHICLE_CONSTRUCTION_ISSUES, VEHICLE_MOVEMENT_EFFECTS,
} from "@/modules/character-assets/domain/vehicle-construction";
import type { CharacterDocument } from "@/lib/types/character";
import { LazyCharacterRepository } from "@/services/repository/lazy-character-repo";
import {
  commitInventoryEdit,
  type InventorySheetSnapshot,
} from "./inventory-edit";
import type {
  CharacterAsset,
  EquipmentHeadquartersSize,
  EquipmentVehicleMovementMode,
  EquipmentVehicleSize,
  VehicleConstructionFeatureId,
} from "@/modules/character-assets";
import {
  calculateEquipmentPointBreakdown,
  getVehicleSizeBaseline,
} from "@/modules/character-assets/domain/asset-budget";
import {
  assetToDraft,
  createCharacterAssetFromDraft,
  createEmptyAssetDraft,
  buildHeadquartersProfile,
  createStructuredHeadquartersDraft,
  buildVehicleProfile,
  createStructuredVehicleProfileDraft,
  vehicleProfileToDraft,
  validateAssetDraft,
  type AssetDraft,
  type AssetDraftErrors,
  type HeadquartersProfileDraft,
  type VehicleProfileDraft,
} from "./inventory-form";
import {
  SESSION_EQUIPMENT_IDS,
  SESSION_EQUIPMENT_PRESETS,
  type SessionEquipmentPreset,
} from "@/modules/character-assets/domain/session-equipment";
import { defaultOperationalProfile, InventoryOperationalProfile, operationalProfileChoice } from "./inventory-operational-profile";
import { InventorySkeleton } from "./inventory-skeleton";

const VEHICLE_SIZE_OPTIONS: readonly {
  value: EquipmentVehicleSize;
  label: string;
}[] = [
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "huge", label: "Huge" },
  { value: "gargantuan", label: "Gargantuan" },
  { value: "colossal", label: "Colossal" },
  { value: "awesome", label: "Awesome" },
];

const VEHICLE_MOVEMENT_MODES: readonly {
  value: EquipmentVehicleMovementMode;
  label: string;
}[] = [
  { value: "ground", label: "Ground" },
  { value: "water", label: "Water" },
  { value: "air", label: "Air" },
  { value: "space", label: "Space" },
  { value: "special", label: "Special" },
];

export default function Inventory() {
  const { selectedCharacter, setSelectedCharacter } = useCharacter();
  const { user, isAdmin } = useAuth();
  if (!user || !selectedCharacter) return <InventorySkeleton />;
  return (
    <InventoryEditor
      key={JSON.stringify([
        user.uid,
        selectedCharacter.userId,
        selectedCharacter.id,
      ])}
      character={selectedCharacter}
      actorUid={user.uid}
      isAdmin={isAdmin}
      onPersisted={setSelectedCharacter}
    />
  );
}

function InventoryEditor({
  character,
  actorUid,
  isAdmin,
  onPersisted,
}: {
  character: CharacterDocument;
  actorUid: string;
  isAdmin: boolean;
  onPersisted: (character: CharacterDocument) => void;
}) {
  const { buildReport, isReady, isSyncing } = useCharacterSheet();
  const { id, userId, version } = character;
  const canUploadImage = isLocalMode || actorUid === userId;
  const sheet = useMemo<InventorySheetSnapshot>(
    () => ({ id, userId, version }),
    [id, userId, version],
  );
  const liveSheet = useRef<InventorySheetSnapshot | null>(null);
  const formSheet = useRef<InventorySheetSnapshot | null>(null);
  useLayoutEffect(() => {
    liveSheet.current = sheet;
    return () => {
      liveSheet.current = null;
    };
  }, [sheet]);
  const repository = useMemo(
    () => new LazyCharacterRepository(userId),
    [userId],
  );
  const [media, setMedia] = useState<{
    version: number;
    photos: InventoryItemMediaMap;
  }>();
  const photos: InventoryItemMediaMap =
    media?.version === version ? media.photos : {};
  useEffect(() => {
    if (isLocalMode) return;
    let active = true;
    void readInventoryItemImages(userId, id)
      .then((data) => {
        if (
          active &&
          liveSheet.current === sheet &&
          data.newVersion === version
        ) {
          setMedia((previous) =>
            previous && previous.version > version
              ? previous
              : { version, photos: data.inventoryItemMedia },
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id, userId, version, sheet]);
  const persist = async (
    submitted: InventorySheetSnapshot,
    nextAssets: CharacterAsset[],
    mutation?: InventoryItemWriteRequest,
    groupEdit?: EquipmentGroupWrite,
  ) => {
    let newVersion: number;
    const powerInput = mutation?.canonical?.powerChange;
    const addedPower = powerInput && parseCanonicalPowerSelection(powerInput.power);
    if (powerInput && !addedPower) throw new Error("Poder do rascunho não pôde ser confirmado.");
    const nextPowers = addedPower ? [...character.powers, addedPower] : character.powers;
    if (isLocalMode) {
      const result = await repository.updateCharacter(
        submitted.id,
        { assets: nextAssets, ...(addedPower ? { powers: nextPowers } : {}) },
        { baseVersion: submitted.version },
      );
      if (!result.success)
        throw new Error(
          "A ficha foi atualizada em outro lugar. Revise o item e tente novamente.",
        );
      newVersion = result.newVersion;
    } else {
      if (!mutation && !groupEdit) throw new Error("Dados do item inválidos.");
      const result = groupEdit
        ? await requestEquipmentGroupWrite(submitted.userId, submitted.id, submitted.version, groupEdit, actorUid)
        : await requestInventoryItemWrite(submitted.userId, submitted.id, submitted.version, mutation!, actorUid);
      newVersion = result.newVersion;
      if (liveSheet.current === submitted)
        setMedia({ version: newVersion, photos: result.inventoryItemMedia });
      if (result.replayed && result.committedVersion !== newVersion) {
        const current = await repository.getCharacter(submitted.id);
        if (current && liveSheet.current === submitted) onPersisted(current);
        return newVersion;
      }
    }
    if (liveSheet.current === submitted) {
      onPersisted({
        ...character,
        assets: nextAssets,
        powers: nextPowers,
        version: newVersion,
        updatedAt: new Date(),
      });
    }
    return newVersion;
  };
  const view = useSyncExternalStore(
    subscribeInventoryView,
    readInventoryView,
    () => "table" as const,
  );
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<InventoryItemFilter>("all");
  const [section, setSection] = useState<InventorySection>("overview");
  const [formOpen, setFormOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const catalogButton = useRef<HTMLButtonElement>(null);
  const catalogDestination = useRef<"editor" | "groups" | null>(null);
  const catalogGroupTarget = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<ImageDraft>(emptyImageDraft);
  const [imageError, setImageError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const savingRef = useRef(false);
  const focusAfterClose = useRef<HTMLElement | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssetDraft>(() => createEmptyAssetDraft());
  const [errors, setErrors] = useState<AssetDraftErrors>({});
  const [useCalculatedPrice, setUseCalculatedPrice] = useState(false);
  const [narrativeMode, setNarrativeMode] = useState(false);
  const [pendingCategory, setPendingCategory] = useState<"equipment" | "device" | "narrative">();
  const categorySelectRef = useRef<HTMLSelectElement>(null);
  const [powerEditorSource, setPowerEditorSource] = useState<{
    target: "device" | "equipment";
    sheet: InventorySheetSnapshot;
    draft: AssetDraft;
    trigger: HTMLButtonElement;
    scrollTop: number;
  }>();
  const powerEditorActive = Boolean(powerEditorSource);
  const itemDialog = useRef<HTMLDivElement>(null);
  const deviceEditorTrigger = useRef<HTMLButtonElement>(null);
  const gearEditorTrigger = useRef<HTMLButtonElement>(null);
  const restorePowerEditorFocus = useRef<{ target: "device" | "equipment"; trigger: HTMLButtonElement; scrollTop: number } | undefined>(undefined);
  const effectPickerFocusScopes = useRef(new Set<symbol>());
  const [builderError, setBuilderError] = useState("");
  const [stagedPower, setStagedPower] = useState<{ power: Power; wire: CanonicalPowerSelection; previousLinks: string[] }>();
  const stableAssetId = useRef<string | undefined>(undefined);
  const operation = useRef<{ payload: string; id: string } | undefined>(undefined);

  const assets = useMemo(() => character.assets ?? [], [character.assets]);
  const powers = character.powers;
  const powerNames = useMemo(
    () => new Map(powers.map((power) => [power.id, power.name || power.id])),
    [powers],
  );
  const campaignCharges = useMemo(() => inventoryCampaignCharges(assets), [assets]);
  const restoreItemEditorFocus = useCallback((fromPicker: boolean) => {
    if (effectPickerFocusScopes.current.size) return;
    const request = restorePowerEditorFocus.current;
    const dialog = itemDialog.current;
    if (!request || !dialog || dialog.querySelector("form")?.hidden) return;
    restorePowerEditorFocus.current = undefined;

    // Do not take focus back from a control the user has already reached.
    const active = document.activeElement;
    if (fromPicker && active !== dialog && active !== document.body &&
        active instanceof HTMLElement && active.isConnected && !active.closest("[hidden]")) return;

    dialog.scrollTop = request.scrollTop;
    const triggerRef = request.target === "device" ? deviceEditorTrigger : gearEditorTrigger;
    (triggerRef.current ?? (request.trigger.isConnected ? request.trigger : dialog))
      .focus({ preventScroll: true });
  }, []);
  const onEffectPickerFocusScopeChange = useCallback((scope: symbol, active: boolean) => {
    if (active) {
      effectPickerFocusScopes.current.add(scope);
    } else {
      effectPickerFocusScopes.current.delete(scope);
      restoreItemEditorFocus(true);
    }
  }, [restoreItemEditorFocus]);
  useLayoutEffect(() => {
    if (!formOpen) {
      effectPickerFocusScopes.current.clear();
      restorePowerEditorFocus.current = undefined;
    } else if (!powerEditorActive) {
      restoreItemEditorFocus(false);
    }
  }, [formOpen, powerEditorActive, restoreItemEditorFocus]);
  const equipmentAssets = assets.filter((asset) => asset.kind === "equipment");
  const assetNames = useMemo(
    () => new Map(assets.map((asset) => [asset.id, asset.name])),
    [assets],
  );
  const campaignManagedAssetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const asset of assets) {
      if (asset.campaignVehicleContribution) ids.add(asset.id);
      asset.campaignVehicleCostShare?.groupAssetIds.forEach((id) =>
        ids.add(id),
      );
    }
    for (const entry of character.campaignVehicleFunding ?? []) {
      if (entry.role === "owner") entry.groupAssetIds.forEach((id) => ids.add(id));
    }
    return ids;
  }, [assets, character.campaignVehicleFunding]);
  const equipmentBudget = buildReport?.equipmentBudget ??
    calculateEquipmentPointBreakdown(character.advantages ?? [], assets);

  const visible = useMemo(() => browseInventoryItems(assets, powerNames, query, filter),
    [assets, powerNames, query, filter]);
  const referencedVehicleIds = useMemo(
    () =>
      new Set(
        assets.flatMap((item) =>
          item.alternateVehicle
            ? [item.alternateVehicle.baseVehicleAssetId]
            : [],
        ),
      ),
    [assets],
  );
  const { spent, allowance } = equipmentBudget;

  const pricePowers = stagedPower ? [...powers, stagedPower.power] : powers;
  const newCatalogTemplate = !editingId && draft.catalogSource
    ? readEquipmentCatalogEntry(draft.catalogSource.id) : undefined;
  const structuredVehicle = draft.vehicleProfile?.construction && draft.kind === "equipment"
    ? buildVehicleProfile(draft.vehicleProfile) : undefined;
  const vehicleQuote = quoteVehicleConstruction(structuredVehicle);
  const structuredHeadquarters = draft.headquartersProfile?.construction && draft.kind === "equipment"
    ? buildHeadquartersProfile(draft.headquartersProfile) : undefined;
  const headquartersQuote = quoteHeadquartersConstruction(structuredHeadquarters);
  const structuredProfile = structuredVehicle ?? structuredHeadquarters;
  const candidatePrice = formOpen && (!isLocalMode || stagedPower || newCatalogTemplate || structuredProfile) ? deriveCanonicalAssetPrice({
    id: editingId ?? stableAssetId.current ?? "draft-inventory",
    kind: draft.kind,
    name: draft.name,
    pointCost: Number(draft.pointCost),
    linkedPowerIds: draft.kind === "device" ? draft.linkedPowerIds : undefined,
    profile: draft.kind === "equipment" ? structuredProfile ?? draft.preservedProfile : undefined,
    ...(structuredVehicle && draft.alternateVehicleBaseAssetId ? { alternateVehicle: {
      baseVehicleAssetId: draft.alternateVehicleBaseAssetId, fullPointCost: vehicleQuote.status === "priced" ? vehicleQuote.points : 0,
    } } : {}),
  }, { assets, powers: pricePowers }) : undefined;
  const calculated = candidatePrice?.status === "derived" ? candidatePrice : undefined;
  const beforeEquipment = buildReport?.equipmentBudget.remaining ??
    calculateEquipmentPointBreakdown(character.advantages ?? [], assets).remaining;
  const savedDraftItem = assets.find(({ id }) => id === editingId);
  const editingAlternateGroup = !!savedDraftItem?.alternateEquipment;
  const oldEquipment = savedDraftItem?.kind === "equipment" ? savedDraftItem.pointCost : 0;
  const quoteEquipmentRemaining = calculated?.unit === "EP" && !editingAlternateGroup
    ? beforeEquipment + oldEquipment - calculated.points : undefined;
  const catalogRequiresQuote = !!newCatalogTemplate && (newCatalogTemplate.auditedPoints !== null || calculated !== undefined);
  const requiresStructuredVehicleQuote = structuredVehicle !== undefined;
  const requiresStructuredQuote = structuredProfile !== undefined;
  const priceOptIn = requiresStructuredQuote || catalogRequiresQuote || useCalculatedPrice || Boolean(stagedPower);
  const canonicalDevice = priceOptIn && calculated?.unit === "PP" ? calculated : undefined;
  const powerBudgetInput = () => ({
    powerLevel: character.status?.powerLevel ?? 10,
    extraPoints: character.status?.extraPoints ?? 0,
    awardedPowerPoints: character.awardedPowerPoints,
    constructProfile: character.constructProfile,
    attributes: character.attributes ?? [],
    defenses: character.defenses ?? { aparar: 0, esquiva: 0, resistencia: 0, vontade: 0, fortitude: 0 },
    skills: character.skills ?? [],
    advantages: character.advantages ?? [],
    powers,
    assets,
  });
  const draftPlan = stagedPower && canonicalDevice ? planCanonicalAssetEdit(
    powerBudgetInput(),
    { id: editingId ?? stableAssetId.current ?? "draft-inventory", kind: "device", name: draft.name.trim(),
      pointCost: canonicalDevice.points, linkedPowerIds: [stagedPower.power.id] },
    { unit: "PP", points: canonicalDevice.points }, { type: "add", power: stagedPower.power },
  ) : undefined;
  const prices = useMemo(() => new Map(diagnoseInventoryPrices({ assets, powers })
    .map(({ assetId, diagnosis }) => [assetId, diagnosis])), [assets, powers]);
  const priceDiscrepancies = assets.filter((asset) => !campaignManagedAssetIds.has(asset.id) &&
    prices.get(asset.id)?.status === "discrepancy").length;
  const assetIssues = useMemo(() => {
    const results = new Map<string, string[]>();
    const linked = new Map<string, string[]>();
    for (const asset of assets) for (const powerId of asset.linkedPowerIds ?? []) {
      const ids = linked.get(powerId) ?? [];
      ids.push(asset.id);
      linked.set(powerId, ids);
    }
    for (const problem of buildReport?.violations ?? []) {
      const itemIndex = /^assets\[(\d+)\](?:\.|$)/u.exec(problem.path);
      const powerIndex = /^powers\[(\d+)\](?:\.|$)/u.exec(problem.path);
      const item = itemIndex ? assets[Number(itemIndex[1])] : undefined;
      const power = powerIndex ? powers[Number(powerIndex[1])] : undefined;
      const affected = item ? [item.id] : power ? linked.get(power.id) ?? [] : [];
      for (const id of affected) {
        const messages = results.get(id) ?? [];
        if (!messages.includes(problem.message)) messages.push(problem.message);
        results.set(id, messages);
      }
    }
    return results;
  }, [assets, powers, buildReport?.violations]);
  const ownerResources = actorUid === userId;
  const entityResources = !!character.constructProfile || (character.advantages ?? [])
    .some(({ advantageId }) => advantageId === "capanga" || advantageId === "sidekick") ||
    (powers ?? []).some((power) => power.effects?.some(({ id }) => id === "invocar"));
  const activeSection = !ownerResources || (section === "entities" && !entityResources) ? "overview" : section;
  const showItems = activeSection === "overview" || activeSection === "items";
  const showResource = (area: InventorySection) => activeSection === "overview" || activeSection === area;

  if (!isReady) return <InventorySkeleton />;

  const resetForm = () => {
    setUseCalculatedPrice(false);
    setNarrativeMode(false);
    setPendingCategory(undefined);
    setStagedPower(undefined);
    setPowerEditorSource(undefined);
    restorePowerEditorFocus.current = undefined;
    setBuilderError("");
    stableAssetId.current = createClientAssetId();
    operation.current = undefined;
    setEditingId(null);
    setImage(emptyImageDraft);
    setImageError("");
    setSaveError("");
    setDraft(createEmptyAssetDraft());
    setErrors({});
  };

  const chooseCatalogEntry = (entry: EquipmentCatalogEntry, mode: "model" | "custom") => {
    if (actorUid !== userId || savingRef.current || isSyncing) return;
    if (entry.builder === "alternate-equipment") {
      if (!showItems) setSection("items");
      catalogDestination.current = "groups";
      setCatalogOpen(false);
      return;
    }
    const template = createAssetFromCatalog(entry.id, "inventory-catalog-draft");
    if (!template && entry.builder !== "vehicle" && entry.builder !== "headquarters") return;

    resetForm();
    formSheet.current = sheet;
    focusAfterClose.current = catalogButton.current;
    catalogDestination.current = "editor";
    if (template) {
      if (mode === "custom" && template.profile &&
          (template.profile.kind === "weapon" || template.profile.kind === "armor")) {
        const { sessionPreset: _legacy, ...editable } = template.profile;
        template.profile = editable;
      }
      setDraft(assetToDraft(template));
      setUseCalculatedPrice(!isLocalMode && entry.auditedPoints !== null);
    } else {
      setDraft({
        ...createEmptyAssetDraft(),
        ...(entry.builder === "vehicle" ? { vehicleProfile: createStructuredVehicleProfileDraft() }
          : { headquartersProfile: createStructuredHeadquartersDraft() }),
      });
    }
    setCatalogOpen(false);
    setFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current || powerEditorActive || pendingCategory) return;
    if (formSheet.current !== sheet) {
      setSaveError(
        "A ficha mudou. Feche o formulário e reabra o item para revisar os dados.",
      );
      return;
    }
    if (draft.alternateVehicleBaseAssetId &&
        campaignManagedAssetIds.has(draft.alternateVehicleBaseAssetId)) {
      setErrors({ alternateVehicle: "Este veículo-base é gerenciado pelo rateio de uma campanha." });
      return;
    }
    if (editingId && campaignManagedAssetIds.has(editingId)) {
      setErrors({
        name: "Este item é gerenciado pelo rateio de uma campanha.",
      });
      return;
    }
    if (priceOptIn && !calculated) {
      setSaveError(requiresStructuredVehicleQuote && vehicleQuote.status === "unsupported"
        ? VEHICLE_CONSTRUCTION_ISSUES[vehicleQuote.reason]
        : structuredHeadquarters && headquartersQuote.status === "unsupported"
          ? HQ_CONSTRUCTION_ISSUES[headquartersQuote.reason]
          : "Este item não tem um custo calculável. Revise os vínculos ou o perfil.");
      return;
    }
    const priced = priceOptIn ? calculated : undefined;
    if (stagedPower && draftPlan?.status !== "ready") {
      setSaveError("Revise o custo, os vínculos ou o limite de NP antes de salvar o poder com o dispositivo.");
      return;
    }
    const effectiveDraft: AssetDraft = priced ? {
      ...draft,
      pointCost: String(priced.points),
      ...(priced.unit === "PP" ? {
        deviceRemovability: priced.removability,
        deviceIndestructible: priced.indestructible,
      } : {}),
    } : narrativeMode ? { ...draft, pointCost: "0", linkedPowerIds: [],
      preservedProfile: undefined, vehicleProfile: null, headquartersProfile: null,
      alternateVehicleBaseAssetId: "", alternateVehicleFullPointCost: "" } : draft;
    const nextErrors = validateAssetDraft(
      effectiveDraft,
      assets,
      editingId ?? undefined,
    );
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const previousAsset = assets.find((item) => item.id === editingId);
    const asset = createCharacterAssetFromDraft(
      effectiveDraft,
      editingId ?? (stableAssetId.current ??= createClientAssetId()),
    );
    if (isLocalMode && (newCatalogTemplate || structuredProfile)) {
      if (priced) {
        const plan = planCanonicalAssetEdit(powerBudgetInput(), asset, { unit: priced.unit, points: priced.points });
        if (plan.status !== "ready") {
          setSaveError("Não foi possível confirmar o custo ou o saldo da ficha.");
          return;
        }
      } else if (beforeEquipment - asset.pointCost < 0 && asset.pointCost > 0) {
        setSaveError("O item ultrapassa o saldo de PE da ficha.");
        return;
      }
    }
    if (previousAsset?.alternateEquipment &&
        (asset.kind !== previousAsset.kind || asset.pointCost !== previousAsset.pointCost ||
          JSON.stringify(asset.profile) !== JSON.stringify(previousAsset.profile))) {
      setSaveError("Retire o item do grupo antes de mudar seu perfil ou custo.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setImageError("");
    setSaveError("");
    try {
      await commitInventoryEdit({
        sheet,
        currentSheet: () => liveSheet.current,
        prepare: async () => {
          const previousUrl = isLocalMode
            ? previousAsset?.imageUrl
            : externalInventoryImageUrl(previousAsset?.imageUrl);
          const currentImage = previousUrl ? { imageUrl: previousUrl } : {};
          const result = await resolveInventoryImage(image, currentImage, {
            canUpload: canUploadImage,
            expectedUploaderUid: actorUid,
          }).catch((error: unknown) => {
            if (liveSheet.current)
              setImageError(
                error instanceof Error
                  ? error.message
                  : "Não foi possível salvar a imagem.",
              );
            return null;
          });
          if (!result) throw new Error();
          const finalAsset = {
            ...asset,
            ...(result.image.imageUrl
              ? { imageUrl: result.image.imageUrl }
              : {}),
          };
          const keepManaged = image.mode === "keep";
          const removeImage = image.mode === "remove";
          const managedUploadId = result.image.managedUploadId;
          const payload = priced ? JSON.stringify([finalAsset, keepManaged, removeImage, managedUploadId, priced.unit, priced.points, stagedPower?.wire]) : undefined;
          if (payload !== undefined && operation.current?.payload !== payload)
            operation.current = { payload, id: createClientAssetId() };
          const canonical = priced && operation.current ? {
            operationId: operation.current.id,
            quote: { unit: priced.unit, points: priced.points },
            ...(stagedPower ? { powerChange: { type: "add" as const, power: stagedPower.wire } } : {}),
          } : undefined;
          return {
            assets: editingId
              ? assets.map((item) =>
                  item.id === editingId
                    ? { ...finalAsset, ...(previousAsset?.alternateEquipment
                      ? { alternateEquipment: previousAsset.alternateEquipment } : {}) }
                    : item,
                )
              : [...assets, finalAsset],
            uploadedMediaId: result.uploadedMediaId,
            mutation: {
              itemId: asset.id,
              item: finalAsset,
              ...(keepManaged ? { keepManaged: true } : {}),
              ...(removeImage && canonical ? { removeImage: true } : {}),
              ...(managedUploadId ? { managedUploadId } : {}),
              ...(canonical ? { canonical } : {}),
            },
          };
        },
        persist,
        cleanup: cleanupInventoryMedia,
      });
      if (liveSheet.current) setFormOpen(false);
    } catch (error) {
      if (liveSheet.current) {
        if (
          image.mode === "upload" &&
          error instanceof InventoryItemRequestError &&
          error.code === "cover-conflict"
        ) {
          setImageError(error.message);
        } else {
          setSaveError(
            error instanceof Error
              ? error.message
              : "Não foi possível salvar o item.",
          );
        }
      }
    } finally {
      savingRef.current = false;
      if (liveSheet.current) setSaving(false);
    }
  };

  const handleEdit = (asset: CharacterAsset, trigger: HTMLElement) => {
    if (campaignManagedAssetIds.has(asset.id)) return;
    focusAfterClose.current = trigger;
    formSheet.current = sheet;
    setImage(emptyImageDraft);
    setImageError("");
    setSaveError("");
    setFormOpen(true);
    setUseCalculatedPrice(false);
    setPendingCategory(undefined);
    setNarrativeMode(asset.kind === "equipment" && asset.pointCost === 0 && !asset.profile);
    setStagedPower(undefined);
    setBuilderError("");
    operation.current = undefined;
    setEditingId(asset.id);
    setDraft(assetToDraft(asset));
    setErrors({});
  };

  const handleRemove = async (assetId: string) => {
    if (
      savingRef.current ||
      campaignManagedAssetIds.has(assetId) ||
      assets.some(
        (asset) => asset.alternateVehicle?.baseVehicleAssetId === assetId,
      )
    )
      return;
    const removed = assets.find((asset) => asset.id === assetId);
    if (!removed) return;
    if (removed.alternateEquipment) {
      setSaveError("Retire o item do grupo antes de removê-lo do inventário.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    try {
      await commitInventoryEdit({
        sheet,
        currentSheet: () => liveSheet.current,
        prepare: async () => ({
          assets: assets.filter((asset) => asset.id !== assetId),
          mutation: { itemId: assetId, item: null },
        }),
        persist,
        cleanup: cleanupInventoryMedia,
      });
    } catch (error) {
      if (liveSheet.current)
        setSaveError(
          error instanceof Error
            ? error.message
            : "Não foi possível remover o item.",
        );
    } finally {
      savingRef.current = false;
      if (liveSheet.current) setSaving(false);
    }
  };

  const openPowerEditor = (target: "device" | "equipment", trigger: HTMLButtonElement) => {
    if (pendingCategory) return;
    if (formSheet.current !== liveSheet.current || !liveSheet.current) {
      setSaveError("A ficha mudou. Feche o formulário e reabra o item para revisar os dados.");
      return;
    }
    setBuilderError("");
    setPowerEditorSource({ target, sheet: liveSheet.current, draft, trigger, scrollTop: itemDialog.current?.scrollTop ?? 0 });
  };

  const closePowerEditor = () => {
    restorePowerEditorFocus.current = powerEditorSource;
    setPowerEditorSource(undefined);
    setBuilderError("");
  };

  const canStagePowerDraft = (target: "device" | "equipment"): boolean => {
    if (powerEditorSource?.target === target && powerEditorSource.sheet === liveSheet.current &&
        formSheet.current === liveSheet.current && powerEditorSource.draft === draft &&
        draft.kind === target && !narrativeMode && !savingRef.current &&
        (target !== "device" || actorUid === userId)) return true;
    setBuilderError("A ficha ou o item mudou. Volte ao item e reabra o editor para revisar o rascunho.");
    return false;
  };

  const stageBuiltPower = (built: Power): boolean => {
    if (!canStagePowerDraft("device")) return false;
    const wire = selectInventoryPower(built);
    const normalized = wire && parseCanonicalPowerSelection(wire);
    const original = normalized && deriveCanonicalAssetPrice({
      id: editingId ?? stableAssetId.current ?? "draft-inventory",
      kind: "device", name: draft.name, pointCost: 0, linkedPowerIds: [built.id],
    }, { assets, powers: [...powers, built] });
    const candidate = normalized && deriveCanonicalAssetPrice({
      id: editingId ?? stableAssetId.current ?? "draft-inventory",
      kind: "device", name: draft.name, pointCost: 0, linkedPowerIds: [normalized.id],
    }, { assets, powers: [...powers, normalized] });
    if (!wire || !normalized || original?.status !== "derived" || candidate?.status !== "derived" ||
        original.points !== candidate.points) {
      setBuilderError("Esta combinação ainda não tem um preço confirmado para criar pelo Inventário.");
      return false;
    }
    setStagedPower({
      power: normalized,
      wire,
      previousLinks: stagedPower?.previousLinks ?? draft.linkedPowerIds,
    });
    setDraft((prev) => ({ ...prev, name: prev.name || normalized.name, linkedPowerIds: [normalized.id] }));
    setErrors((prev) => ({ ...prev, linkedPowerIds: undefined }));
    setBuilderError("");
    setSaveError("");
    return true;
  };

  const stageGearComponent = (built: Power): boolean => {
    if (!canStagePowerDraft("equipment")) return false;
    const component = selectInventoryProtectionComponent(built);
    if (!component) {
      setBuilderError("Somente Proteção simples, sem modificadores ou condições, tem preço confirmado como componente de equipamento.");
      return false;
    }
    const { power: normalized, points: rank } = component;
    setDraft((previous) => ({
      ...previous, name: previous.name || normalized.name, pointCost: String(rank),
      vehicleProfile: null, headquartersProfile: null,
      alternateVehicleBaseAssetId: "", alternateVehicleFullPointCost: "",
      preservedProfile: { kind: "armor", category: "archaic", protectionRank: rank },
      descriptors: [...new Set([
        ...previous.descriptors.split(",").map((tag) => tag.trim()).filter(Boolean),
        ...normalized.descriptors, ...(normalized.effectDescriptors?.protecao ?? []),
      ])].join(", "),
      notes: [previous.notes, normalized.notes, normalized.effectOptions?.protecao?.description]
        .filter((value, index, values) => value?.trim() && values.indexOf(value) === index).join("\n"),
    }));
    setUseCalculatedPrice(!isLocalMode);
    setErrors((previous) => ({ ...previous, profile: undefined, pointCost: undefined }));
    setBuilderError("");
    return true;
  };

  const togglePower = (powerId: string) => {
    setDraft((previous) => ({
      ...previous,
      linkedPowerIds: previous.linkedPowerIds.includes(powerId)
        ? previous.linkedPowerIds.filter((id) => id !== powerId)
        : [...previous.linkedPowerIds, powerId],
    }));
    setErrors((previous) => ({ ...previous, linkedPowerIds: undefined }));
  };

  const category = narrativeMode ? "narrative" : draft.kind;
  const applyCategory = (choice: "equipment" | "device" | "narrative") => {
    const narrative = choice === "narrative";
    const keepEquipmentConfiguration = choice === "equipment";
    const kind = narrative ? "equipment" : choice;
    setNarrativeMode(narrative);
    setStagedPower(undefined);
    setUseCalculatedPrice(false);
    setDraft((previous) => ({
      ...previous,
      kind,
      pointCost: previous.alternateVehicleBaseAssetId
        ? (previous.alternateVehicleFullPointCost ?? previous.pointCost)
        : previous.pointCost,
      alternateVehicleBaseAssetId: "",
      alternateVehicleFullPointCost: "",
      ...(!editingId && !keepEquipmentConfiguration ? { catalogSource: undefined } : {}),
      linkedPowerIds: kind === "device" ? previous.linkedPowerIds : [],
      vehicleProfile: keepEquipmentConfiguration ? previous.vehicleProfile : null,
      headquartersProfile: keepEquipmentConfiguration ? previous.headquartersProfile : null,
      preservedProfile: keepEquipmentConfiguration ? previous.preservedProfile : undefined,
    }));
    setErrors((previous) => ({ ...previous, linkedPowerIds: undefined }));
    setPendingCategory(undefined);
  };

  const finishCategoryChange = (confirmed: boolean) => {
    if (confirmed && pendingCategory) applyCategory(pendingCategory);
    else setPendingCategory(undefined);
    categorySelectRef.current?.focus();
  };

  const chooseCategory = (choice: string) => {
    if (choice !== "equipment" && choice !== "device" && choice !== "narrative") return;
    if (choice === category) {
      setPendingCategory(undefined);
      return;
    }
    const wouldDropDevice = choice !== "device" && (!!stagedPower || draft.linkedPowerIds.length > 0);
    const wouldDropEquipment = category === "equipment" && choice !== "equipment" &&
      !!(draft.preservedProfile || draft.vehicleProfile || draft.headquartersProfile || draft.alternateVehicleBaseAssetId);
    if (wouldDropDevice || wouldDropEquipment) setPendingCategory(choice);
    else applyCategory(choice);
  };

  const handleProfileKindChange = (value: string) => {
    const operationalProfile = defaultOperationalProfile(value);
    if (operationalProfile) setUseCalculatedPrice(!isLocalMode);
    else setUseCalculatedPrice(false);
    setDraft((previous) => {
      if ((SESSION_EQUIPMENT_IDS as readonly string[]).includes(value)) {
        const preset =
          SESSION_EQUIPMENT_PRESETS[value as SessionEquipmentPreset];
        return {
          ...previous,
          name: previous.name || preset.label,
          pointCost: String(preset.pointCost),
          vehicleProfile: null,
          headquartersProfile: null,
          alternateVehicleBaseAssetId: "",
          alternateVehicleFullPointCost: "",
          preservedProfile: preset.profile,
        };
      }
      if (operationalProfile) {
        return {
          ...previous,
          pointCost: previous.alternateVehicleBaseAssetId
            ? previous.alternateVehicleFullPointCost ?? previous.pointCost
            : previous.pointCost,
          vehicleProfile: null,
          headquartersProfile: null,
          alternateVehicleBaseAssetId: "",
          alternateVehicleFullPointCost: "",
          preservedProfile: operationalProfile,
        };
      }
      if (value === "vehicle") {
        return {
          ...previous,
          vehicleProfile:
            previous.vehicleProfile ?? createStructuredVehicleProfileDraft(),
          headquartersProfile: null,
          preservedProfile: undefined,
        };
      }

      if (value === "headquarters") {
        return {
          ...previous,
          pointCost: previous.alternateVehicleBaseAssetId
            ? (previous.alternateVehicleFullPointCost ?? previous.pointCost)
            : previous.pointCost,
          vehicleProfile: null,
          alternateVehicleBaseAssetId: "",
          alternateVehicleFullPointCost: "",
          headquartersProfile:
            previous.headquartersProfile ??
            createStructuredHeadquartersDraft(),
          preservedProfile: undefined,
        };
      }

      if (value === "preserved") return previous;

      return {
        ...previous,
        pointCost: previous.alternateVehicleBaseAssetId
          ? (previous.alternateVehicleFullPointCost ?? previous.pointCost)
          : previous.pointCost,
        vehicleProfile: null,
        alternateVehicleBaseAssetId: "",
        alternateVehicleFullPointCost: "",
        headquartersProfile: null,
        preservedProfile: undefined,
      };
    });
    setErrors((previous) => ({ ...previous, profile: undefined }));
  };

  const updateVehicleProfile = (
    updater: (profile: VehicleProfileDraft) => VehicleProfileDraft,
  ) => {
    setDraft((previous) =>
      previous.vehicleProfile === null || previous.vehicleProfile === undefined
        ? previous
        : { ...previous, vehicleProfile: updater(previous.vehicleProfile) },
    );
    setErrors((previous) => ({ ...previous, profile: undefined }));
  };

  const changeVehicleSize = (size: EquipmentVehicleSize) => {
    const baseline = getVehicleSizeBaseline(size);
    updateVehicleProfile((profile) => ({
      ...profile,
      size,
      strength: String(baseline.strength),
      defense: String(baseline.defense),
      toughness: String(baseline.toughness),
    }));
  };

  const updateHeadquartersProfile = (
    updater: (profile: HeadquartersProfileDraft) => HeadquartersProfileDraft,
  ) => {
    setDraft((previous) =>
      previous.headquartersProfile === null ||
      previous.headquartersProfile === undefined
        ? previous
        : {
            ...previous,
            headquartersProfile: updater(previous.headquartersProfile),
          },
    );
    setErrors((previous) => ({ ...previous, profile: undefined }));
  };

  const changeHeadquartersSize = (size: EquipmentHeadquartersSize) => {
    updateHeadquartersProfile((profile) => ({ ...profile, size }));
  };

  const addVehicleMovement = () => {
    updateVehicleProfile((profile) => {
      const nextMode = VEHICLE_MOVEMENT_MODES.find(
        (option) =>
          (!profile.construction || Object.hasOwn(VEHICLE_MOVEMENT_EFFECTS, option.value)) &&
          !profile.speed.some((movement) => movement.mode === option.value),
      )?.value;
      if (nextMode === undefined) return profile;
      return {
        ...profile,
        speed: [...profile.speed, profile.construction && nextMode in VEHICLE_MOVEMENT_EFFECTS ? {
          mode: nextMode, effectId: VEHICLE_MOVEMENT_EFFECTS[nextMode as keyof typeof VEHICLE_MOVEMENT_EFFECTS].effectId,
          rank: String(VEHICLE_MOVEMENT_EFFECTS[nextMode as keyof typeof VEHICLE_MOVEMENT_EFFECTS].minimum),
        } : { mode: nextMode, effectId: "", rank: "0" }],
      };
    });
  };

  const profileChoice = draft.vehicleProfile
    ? "vehicle"
    : draft.headquartersProfile
      ? "headquarters"
      : draft.preservedProfile
        ? operationalProfileChoice(draft.preservedProfile)
        : "none";

  const alternateCharges = getAlternateEquipmentCharges(assets);
  return (
    <div className="space-y-6">
      <InventoryHeading
        description={<>{spent} de {allowance} pontos de equipamento usados
          <span className="ml-2 whitespace-nowrap">· Saldo: {equipmentBudget.remaining} PE</span>
        </>}
        busy={isSyncing}
        action={
        <div className="flex flex-wrap gap-2">
        <Button
          ref={catalogButton}
          disabled={saving}
          type="button"
          variant="outline"
          className="min-h-11 md:min-h-9"
          onClick={() => { catalogDestination.current = null; setCatalogOpen(true); }}
        >
          <BookOpen aria-hidden="true" /> Catálogo de equipamentos
        </Button>
        <Button
          ref={addButton}
          disabled={saving}
          type="button"
          className="min-h-11 md:min-h-9"
          onClick={(event) => {
            resetForm();
            formSheet.current = sheet;
            focusAfterClose.current = event.currentTarget;
            setFormOpen(true);
          }}
        >
          <Plus aria-hidden="true" /> Adicionar item
        </Button>
        </div>
        }
      />
      {ownerResources && <div role="group" aria-label="Áreas do inventário" className="flex flex-wrap gap-1.5">
        {([
          ["overview", "Visão geral"], ["items", "Itens"],
          ...(entityResources ? [["entities", "Fichas e constructos"] as const] : []),
          ["workshop", "Projetos"], ["scene", "Em cena"],
        ] as const).map(([id, label]) => <Button key={id} type="button" variant={activeSection === id ? "secondary" : "ghost"}
          size="sm" className="min-h-11" aria-pressed={activeSection === id} onClick={() => setSection(id)}>
          {label}
        </Button>)}
      </div>}
      <InventoryEquipmentCatalog open={catalogOpen} onOpenChange={setCatalogOpen} onChoose={chooseCatalogEntry}
        canSelect={actorUid === userId && !isSyncing && !saving}
        returnFocus={() => {
          const destination = catalogDestination.current;
          catalogDestination.current = null;
          if (destination === "editor") return;
          if (destination === "groups") catalogGroupTarget.current?.focus();
          else catalogButton.current?.focus();
        }} />
      <div hidden={!showItems} ref={catalogGroupTarget} tabIndex={-1} role="region" aria-label="Grupos de Equipamento Alternativo">
      <InventoryEquipmentGroups
        assets={assets} advantages={character.advantages ?? []} version={version} protectedAssetIds={campaignManagedAssetIds}
        canEdit={actorUid === userId && !isSyncing}
        onSave={async (edit, next, observed) => {
          const submitted = liveSheet.current;
          if (!submitted || submitted.version !== observed || submitted !== sheet || actorUid !== userId)
            throw new Error("A ficha mudou. Reabra o grupo e confira o custo.");
          if (isLocalMode) {
            const remaining = calculateEquipmentPointBreakdown(character.advantages ?? [], next).remaining;
            if (remaining < 0 && remaining < allowance - spent)
              throw new Error("O grupo ultrapassa o saldo de PE da ficha.");
          }
          await persist(submitted, [...next], undefined, edit);
        }}
      />
      </div>
      {!formOpen && saveError && <FieldError message={saveError} />}
      {priceDiscrepancies > 0 && (
        <p className="text-sm text-muted-foreground">
          {priceDiscrepancies === 1 ? "1 item tem custo diferente do cálculo." :
            `${priceDiscrepancies} itens têm custo diferente do cálculo.`} Nada é alterado sem confirmação.
        </p>
      )}
      {spent > allowance && (
        <p role="status" className="text-sm text-destructive">
          O custo dos equipamentos excede a vantagem Equipamento.
        </p>
      )}
      <div hidden={!showItems} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-end gap-2">
          <Input ref={searchInput} type="search" aria-label="Buscar itens" placeholder="Buscar itens"
            className="min-h-11 w-full sm:max-w-xs" value={query} onChange={(event) => setQuery(event.target.value)} />
          <label className="min-w-0 space-y-1 text-xs text-muted-foreground">
            <span className="block">Categoria</span>
            <NativeSelect className="min-h-11" value={filter} onChange={(event) => setFilter(readItemFilter(event.target.value))}>
              {ITEM_FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
          </label>
        </div>
        <div
          role="group"
          aria-label="Visualização do inventário"
          className="flex gap-1 rounded-md border p-1"
        >
          <Button
            type="button"
            size="sm"
            className="min-h-11 md:min-h-8"
            variant={view === "table" ? "secondary" : "ghost"}
            aria-pressed={view === "table"}
            onClick={() => setInventoryView("table")}
          >
            <List aria-hidden="true" /> Tabela
          </Button>
          <Button
            type="button"
            size="sm"
            className="min-h-11 md:min-h-8"
            variant={view === "cards" ? "secondary" : "ghost"}
            aria-pressed={view === "cards"}
            onClick={() => setInventoryView("cards")}
          >
            <LayoutGrid aria-hidden="true" /> Cards
          </Button>
        </div>
      </div>
      {visible.length === 0 && (
        <div className="space-y-1 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          <p role="status">{assets.length === 0
            ? "O inventário está vazio. Use Adicionar item para começar."
            : "Nenhum item corresponde à busca e à categoria."}</p>
          {assets.length > 0 && (query || filter !== "all") &&
            <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => {
              setQuery(""); setFilter("all");
              searchInput.current?.focus();
            }}>Limpar filtros</Button>}
        </div>
      )}
      {(["equipment", "device"] as const).map((kind) => {
        const items = visible.filter((asset) => asset.kind === kind);
        if (!items.length) return null;
        return (
          <section
            key={kind}
            aria-labelledby={`inventory-${kind}`}
            className="space-y-2"
          >
            <h2 id={`inventory-${kind}`} className="text-sm font-semibold">
              {kind === "equipment"
                ? "Equipamentos"
                : "Dispositivos ligados a poderes"}
              <span className="ml-2 font-normal text-muted-foreground">
                {items.length}
              </span>
            </h2>
            {view === "table" && (
              <div
                aria-hidden="true"
                className="hidden grid-cols-[minmax(0,1fr)_5rem_8rem] items-center gap-2 px-3 text-xs text-muted-foreground md:grid"
              >
                <span>Item</span>
                <span>Custo</span>
                <span>Ações</span>
              </div>
            )}
            <ul
              className={
                view === "cards"
                  ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3"
                  : "divide-y rounded-md border"
              }
            >
              {items.map((asset) => (
                <li key={asset.id} className="min-w-0">
                  <AssetRow
                    asset={asset}
                    managedPhoto={photos[asset.id]?.imageUrl}
                    view={view}
                    powerNames={powerNames}
                    alternateBaseName={
                      asset.alternateVehicle
                        ? assetNames.get(
                            asset.alternateVehicle.baseVehicleAssetId,
                          )
                        : undefined
                    }
                    onEdit={(trigger) => handleEdit(asset, trigger)}
                    onRemove={() => handleRemove(asset.id)}
                    readOnly={campaignManagedAssetIds.has(asset.id)}
                    alternatePoints={alternateCharges.get(asset.id)}
                    campaignCharge={campaignCharges.get(asset.id)}
                    pricing={prices.get(asset.id)}
                    issues={assetIssues.get(asset.id)}
                    removeDisabled={referencedVehicleIds.has(asset.id) || !!asset.alternateEquipment}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      </div>
      {ownerResources && entityResources && <div hidden={!showResource("entities")}>
        <InventoryEntityLinks sheet={character} viewerId={actorUid} isAdmin={isAdmin} ownerPowerPoints={buildReport?.budget?.initial} />
      </div>}
      {ownerResources && <div hidden={!showResource("workshop")}>
        <InventoryInventionWorkshop character={character} isAdmin={isAdmin} />
      </div>}
      {ownerResources && <div hidden={!showResource("scene")}>
        <InventorySceneContext owner={userId} sheet={id} isAdmin={isAdmin} assets={assets} powers={powers} />
      </div>}

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!savingRef.current && !powerEditorActive) setFormOpen(open);
        }}
      >
        <DialogContent
          ref={itemDialog}
          className={powerEditorActive
            ? "flex h-[100dvh] max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[min(90dvh,56rem)] sm:w-[calc(100%-2rem)] sm:max-w-6xl sm:rounded-xl"
            : "max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto p-4 sm:p-6"}
          showCloseButton={false}
          onInteractOutside={(event) => {
            if (powerEditorActive || pendingCategory) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (pendingCategory) {
              event.preventDefault();
              finishCategoryChange(false);
              return;
            }
            if (powerEditorActive) {
              event.preventDefault();
              closePowerEditor();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = focusAfterClose.current;
            if (trigger?.isConnected) trigger.focus();
            else addButton.current?.focus();
          }}
        >
          {powerEditorSource ? (
            <CustomDescriptorsProvider>
              <InventoryDraftPowerEditor
                target={powerEditorSource.target}
                editingPower={powerEditorSource.target === "device" ? stagedPower?.power : undefined}
                error={builderError} onCancel={closePowerEditor}
                onStage={powerEditorSource.target === "device" ? stageBuiltPower : stageGearComponent}
                onEffectPickerFocusScopeChange={onEffectPickerFocusScopeChange} />
            </CustomDescriptorsProvider>
          ) : <DialogHeader>
            <DialogTitle>
              {editingId ? "Editar item" : "Adicionar item"}
            </DialogTitle>
            <DialogDescription>
              Equipamentos e dispositivos desta ficha.
            </DialogDescription>
          </DialogHeader>}
          <form hidden={powerEditorActive} className="min-w-0 space-y-4" onSubmit={handleSubmit}>
            <fieldset disabled={saving} className="min-w-0 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="asset-name">Nome</Label>
                <Input
                  id="asset-name"
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Ex.: Kit médico"
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && <FieldError message={errors.name} />}
              </div>

              {draft.kind === "device" && (
                <div className="space-y-2">
                  <Label htmlFor="asset-device-removability">
                    Removibilidade da sessão
                  </Label>
                  <NativeSelect
                    id="asset-device-removability"
                    value={canonicalDevice
                      ? (canonicalDevice.removability ?? "no-discount")
                      : (draft.deviceRemovability ?? "removable")}
                    disabled={Boolean(canonicalDevice)}
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    onChange={(event) => {
                      const mode =
                        event.target.value === "easily-removable"
                          ? "easily-removable"
                          : "removable";
                      setDraft((previous) => ({
                        ...previous,
                        deviceRemovability: mode,
                      }));
                    }}
                  >
                    {canonicalDevice && !canonicalDevice.removability &&
                      <option value="no-discount">Sem desconto Removível</option>}
                    <option value="removable">Removível</option>
                    <option value="easily-removable">
                      Facilmente removível
                    </option>
                  </NativeSelect>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={canonicalDevice?.indestructible ?? draft.deviceIndestructible === true}
                      disabled={Boolean(canonicalDevice)}
                      onCheckedChange={(state) =>
                        setDraft((previous) => ({
                          ...previous,
                          deviceIndestructible: state === true,
                        }))
                      }
                    />
                    Indestrutível contra dano normal
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {canonicalDevice
                      ? "O custo calculado usa os ajustes do poder vinculado."
                      : "Ao aplicar o custo calculado, estes ajustes virão do poder vinculado."}
                  </p>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="asset-kind">Tipo</Label>
                  <NativeSelect
                    id="asset-kind"
                    value={narrativeMode ? "narrative" : draft.kind}
                    ref={categorySelectRef}
                    onChange={(event) => chooseCategory(event.target.value)}
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="equipment">Equipamento</option>
                    <option value="device">Dispositivo</option>
                    <option value="narrative">Item narrativo (sem custo)</option>
                  </NativeSelect>
                  {pendingCategory && (
                    <div className="space-y-2 rounded-md border border-border p-3">
                      <p role="alert" className="text-sm">
                        {category === "device"
                          ? "Trocar o tipo descarta o poder do rascunho e remove os vínculos incompatíveis deste item. Nenhum poder já salvo será excluído."
                          : "Trocar o tipo deixa de usar a configuração de equipamento deste rascunho."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => finishCategoryChange(false)}>Manter tipo atual</Button>
                        <Button type="button" size="sm" onClick={() => finishCategoryChange(true)}>Confirmar troca de tipo</Button>
                      </div>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="asset-cost">
                    {draft.kind === "equipment"
                      ? "Custo (pontos de equipamento)"
                      : canonicalDevice ? "Custo calculado (PP)" : "Custo informativo (PP)"}
                  </Label>
                  <Input
                    id="asset-cost"
                    type="number"
                    min="0"
                    step="1"
                    value={
                      narrativeMode ? "0" : priceOptIn && calculated ? String(calculated.points) :
                      draft.alternateVehicleBaseAssetId ? "1" : draft.pointCost
                    }
                    disabled={Boolean(
                      narrativeMode || priceOptIn || draft.alternateVehicleBaseAssetId ||
                      draft.preservedProfile?.sessionPreset,
                    )}
                    onChange={(event) =>
                      setDraft((previous) => ({
                        ...previous,
                        pointCost: event.target.value,
                      }))
                    }
                    aria-invalid={Boolean(errors.pointCost)}
                  />
                  {errors.pointCost && (
                    <FieldError message={errors.pointCost} />
                  )}
                </div>
              </div>

              {(calculated || priceOptIn) && !stagedPower && !narrativeMode &&
                  (!editingAlternateGroup || requiresStructuredQuote) && (
                <div className="space-y-1 rounded-md border p-3">
                  <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                    <Checkbox checked={priceOptIn} disabled={catalogRequiresQuote || requiresStructuredQuote}
                      onCheckedChange={(selected) => {
                        setUseCalculatedPrice(selected === true);
                        setSaveError("");
                      }} />
                    {requiresStructuredQuote ? structuredHeadquarters ? "Custo calculado da sede estruturada" : "Custo calculado do veículo estruturado"
                      : catalogRequiresQuote ? "Custo calculado obrigatório no catálogo" : "Aplicar custo calculado"}
                  </label>
                  <p className="text-sm text-muted-foreground" role="status">
                    {calculated
                      ? priceOptIn
                        ? `${calculated.points} ${calculated.unit === "EP" ? "PE" : "PP"} serão registrados ao salvar.`
                        : `${calculated.points} ${calculated.unit === "EP" ? "PE" : "PP"} calculados. O custo informado fica como está até você optar por aplicar.`
                      : "O perfil ou os vínculos atuais não têm um custo calculável."}
                  </p>
                  {quoteEquipmentRemaining !== undefined && (
                    <p className="text-sm text-muted-foreground">
                      Saldo de PE ao aplicar: {beforeEquipment} → {quoteEquipmentRemaining}.
                    </p>
                  )}
                  {calculated?.unit === "PP" && (
                    <p className="text-sm text-muted-foreground">
                      O poder já conta no orçamento de PP da ficha. Este vínculo não cobra PP novamente.
                    </p>
                  )}
                </div>
              )}

              {editingAlternateGroup && (
                <p className="rounded-md border p-3 text-sm text-muted-foreground">
                  Retire o item do grupo antes de mudar seu perfil ou custo.
                </p>
              )}

              <InventoryImageFields
                draft={image}
                canUpload={canUploadImage}
                onChange={(value) => {
                  setImage(value);
                  setImageError("");
                }}
                currentUrl={
                  (editingId && photos[editingId]?.imageUrl) ||
                  assets.find((asset) => asset.id === editingId)?.imageUrl
                }
                currentManaged={Boolean(
                  editingId && photos[editingId]?.imageUrl,
                )}
                error={imageError}
              />

              <details className="space-y-2 rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                  Descritores
                </summary>
                <Label className="sr-only" htmlFor="asset-descriptors">
                  Descritores
                </Label>
                <Input
                  id="asset-descriptors"
                  value={draft.descriptors}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      descriptors: event.target.value,
                    }))
                  }
                  placeholder="Separe por vírgulas"
                />
              </details>

              {!narrativeMode && (
                <p className="text-xs text-muted-foreground">
                  {draft.kind === "device"
                    ? "Dispositivos usam os PP do poder vinculado. Opções sem preço confirmado exigem revisão, não liberam efeitos automaticamente."
                    : "Equipamentos usam PE. Para ter efeito automático, o perfil deve ser reconhecido e ter o custo calculado."}
                </p>
              )}
              {narrativeMode && (
                <p role="status" className="text-sm text-muted-foreground">
                  Item de história, sem custo em PE e sem conceder efeitos na mesa.
                </p>
              )}
              {draft.kind === "equipment" && !narrativeMode && (
                <details
                  open={
                    profileChoice !== "none" ||
                    Boolean(errors.profile || errors.alternateVehicle)
                      ? true
                      : undefined
                  }
                  className="space-y-3 rounded-md border p-3"
                >
                  <summary className="cursor-pointer text-sm font-medium">
                    Opções de equipamento
                  </summary>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="asset-profile-kind">Perfil</Label>
                      <Button ref={gearEditorTrigger} type="button" disabled={!!pendingCategory} variant="outline" className="min-h-11 max-w-full whitespace-normal text-wrap leading-snug"
                        onClick={(event) => openPowerEditor("equipment", event.currentTarget)}>Compor componente de proteção</Button>
                    </div>
                    <NativeSelect
                      id="asset-profile-kind"
                      value={profileChoice}
                      onChange={(event) =>
                        handleProfileKindChange(event.target.value)
                      }
                      className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                    >
                      <option value="none">Sem perfil operacional</option>
                      {draft.preservedProfile &&
                        profileChoice === "preserved" && (
                          <option value="preserved">
                            {draft.preservedProfile.kind === "armor"
                              ? `Proteção · ${draft.preservedProfile.protectionRank ?? 0}`
                              : `Perfil existente (${draft.preservedProfile.kind})`}
                          </option>
                        )}
                      <option value="close-damage">Dano de perto</option>
                      <option value="ranged-damage">Dano à distância</option>
                      <option value="protection">
                        {profileChoice === "protection" && draft.preservedProfile?.kind === "armor"
                          ? `Proteção · ${draft.preservedProfile.protectionRank ?? 0}` : "Proteção"}
                      </option>
                      <option value="shield">Escudo</option>
                      <option value="multi-tool">Multiferramenta</option>
                      <option value="vehicle">Veículo</option>
                      <option value="headquarters">Quartel-general</option>
                      {SESSION_EQUIPMENT_IDS.map((id) => (
                        <option value={id} key={id}>
                          {SESSION_EQUIPMENT_PRESETS[id].label}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>

                  {draft.preservedProfile?.sessionPreset && (
                    <p className="text-sm text-muted-foreground">
                      Perfil do Handbook, com custo fixo. Marque o equipamento
                      como pronto na Mesa para utilizá-lo.
                    </p>
                  )}
                  {draft.preservedProfile && (
                    <InventoryOperationalProfile profile={draft.preservedProfile} onChange={(preservedProfile) => {
                      setDraft((previous) => ({ ...previous, preservedProfile }));
                      setErrors((previous) => ({ ...previous, profile: undefined }));
                    }} />
                  )}
                  {draft.preservedProfile && profileChoice === "preserved" && (
                      <p className="text-sm text-muted-foreground">
                        O perfil {draft.preservedProfile.kind} será preservado
                        ao salvar. Escolha outro perfil apenas se quiser substituí-lo.
                      </p>
                    )}

                  {draft.vehicleProfile && (
                    <VehicleProfileFields
                      profile={draft.vehicleProfile}
                      onChange={updateVehicleProfile}
                      onSizeChange={changeVehicleSize}
                      onAddMovement={addVehicleMovement}
                      beforePoints={draft.alternateVehicleBaseAssetId ? Number(draft.alternateVehicleFullPointCost) : Number(draft.pointCost)}
                      onAdopt={(next) => updateVehicleProfile(() => next)}
                      canStartSample={!editingId}
                    />
                  )}
                  {draft.vehicleProfile && (
                    <fieldset className="space-y-2 rounded-md border p-3">
                      <legend className="px-1 text-sm font-medium">
                        Veículo alternativo
                      </legend>
                      <Label htmlFor="alternate-vehicle-base">
                        Veículo-base
                      </Label>
                      <NativeSelect
                        id="alternate-vehicle-base"
                        value={draft.alternateVehicleBaseAssetId ?? ""}
                        onChange={(event) => {
                          const baseVehicleAssetId = event.target.value;
                          setDraft((previous) => {
                            const fullCost =
                              previous.alternateVehicleBaseAssetId
                                ? (previous.alternateVehicleFullPointCost ??
                                  previous.pointCost)
                                : previous.pointCost;
                            return {
                              ...previous,
                              pointCost: baseVehicleAssetId ? "1" : fullCost,
                              alternateVehicleBaseAssetId: baseVehicleAssetId,
                              alternateVehicleFullPointCost: baseVehicleAssetId
                                ? fullCost
                                : "",
                            };
                          });
                          setErrors((previous) => ({
                            ...previous,
                            pointCost: undefined,
                            alternateVehicle: undefined,
                          }));
                        }}
                        className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                      >
                        <option value="">Veículo independente</option>
                        {equipmentAssets
                          .filter(
                            (asset) =>
                              asset.id !== editingId &&
                              !campaignManagedAssetIds.has(asset.id) &&
                              asset.profile?.kind === "vehicle" &&
                              asset.alternateVehicle === undefined,
                          )
                          .map((asset) => (
                            <option key={asset.id} value={asset.id}>
                              {asset.name} · {asset.pointCost} EP
                            </option>
                          ))}
                      </NativeSelect>
                      {draft.alternateVehicleBaseAssetId && (
                        <>
                          <Label htmlFor="alternate-vehicle-full-cost">
                            Custo normal do veículo (EP)
                          </Label>
                          <Input
                            id="alternate-vehicle-full-cost"
                            type="number"
                            min="0"
                            step="1"
                            required
                            disabled={requiresStructuredVehicleQuote}
                            value={requiresStructuredVehicleQuote
                              ? vehicleQuote.status === "priced" ? String(vehicleQuote.points) : ""
                              : draft.alternateVehicleFullPointCost ?? ""}
                            onChange={(event) =>
                              setDraft((previous) => ({
                                ...previous,
                                alternateVehicleFullPointCost:
                                  event.target.value,
                              }))
                            }
                            aria-invalid={Boolean(errors.alternateVehicle)}
                          />
                          <p className="text-xs text-muted-foreground">
                            O custo normal não pode superar o veículo-base. Cada
                            veículo adicional válido conta como 1 ponto de
                            equipamento.
                          </p>
                        </>
                      )}
                      {errors.alternateVehicle && (
                        <FieldError message={errors.alternateVehicle} />
                      )}
                    </fieldset>
                  )}
                  {draft.headquartersProfile && (
                    <HeadquartersProfileFields
                      profile={draft.headquartersProfile}
                      onChange={updateHeadquartersProfile}
                      onSizeChange={changeHeadquartersSize}
                      canStartSample={!editingId}
                      previousCost={Number(draft.pointCost)}
                      onAdopt={(headquartersProfile) => updateHeadquartersProfile(() => headquartersProfile)}
                    />
                  )}
                  {errors.profile && <FieldError message={errors.profile} />}
                </details>
              )}

              {draft.kind === "device" && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">
                    Poderes concedidos
                  </legend>
                  {actorUid === userId && (
                    <div className="flex flex-wrap gap-2">
                      {!stagedPower && (
                        <Button type="button" variant="ghost" className="min-h-11" onClick={() => {
                          setDraft((previous) => ({
                            ...previous, name: previous.name || "Traje equipado",
                            notes: previous.notes || "Componentes planejados: proteção, mobilidade e ferramentas. Compre e configure os efeitos separadamente.",
                          }));
                        }}>Usar estrutura de traje</Button>
                      )}
                      <Button ref={deviceEditorTrigger} type="button" disabled={!!pendingCategory} variant="outline" className="min-h-11" onClick={(event) => openPowerEditor("device", event.currentTarget)}>
                        {stagedPower ? "Editar poder do rascunho" : "Compor poder do dispositivo"}
                      </Button>
                      {stagedPower && (
                        <Button type="button" variant="ghost" className="min-h-11" onClick={() => {
                          const links = stagedPower.previousLinks;
                          setStagedPower(undefined);
                          setDraft((prev) => ({ ...prev, linkedPowerIds: links }));
                        }}>Remover poder do rascunho</Button>
                      )}
                    </div>
                  )}
                  {stagedPower ? (
                    <div className="rounded-md border p-3 text-sm">
                      <p className="font-medium">{stagedPower.power.name}</p>
                      <p className="text-muted-foreground">{stagedPower.power.effects.map(({ name }) => name).join(", ")}.</p>
                      <p className="text-muted-foreground">O poder só será criado ao salvar o item.</p>
                      {draftPlan?.status === "ready" ? (
                        <p role="status">Preço: {canonicalDevice?.points} PP. Saldo de PP: {
                          buildReport?.budget.remaining ?? draftPlan.budget.remaining + (canonicalDevice?.points ?? 0)
                        } → {draftPlan.budget.remaining}. Saldo de PE: {
                          buildReport?.equipmentBudget.remaining ?? draftPlan.equipment.remaining
                        } → {draftPlan.equipment.remaining}.</p>
                      ) : <p role="status" className="text-destructive">Revise o custo e o limite de NP do rascunho.</p>}
                    </div>
                  ) : powers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Crie um poder antes de registrar um dispositivo.
                    </p>
                  ) : (
                    <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
                      {powers.map((power) => (
                        <label
                          key={power.id}
                          className="flex items-start gap-2 text-sm"
                        >
                          <Checkbox
                            checked={draft.linkedPowerIds.includes(power.id)}
                            onCheckedChange={() => togglePower(power.id)}
                            className="mt-0.5 size-4 accent-primary"
                          />
                          <span>{power.name || power.id}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {errors.linkedPowerIds && (
                    <FieldError message={errors.linkedPowerIds} />
                  )}
                </fieldset>
              )}

              <div className="space-y-2">
                <Label htmlFor="asset-notes">Notas</Label>
                <Textarea
                  id="asset-notes"
                  value={draft.notes}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Limites, contexto ou observações…"
                  rows={4}
                />
              </div>
            </fieldset>
            {saveError && <FieldError message={saveError} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setFormOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving || !!pendingCategory}>
                {saving
                  ? "Salvando…"
                  : editingId
                    ? "Salvar item"
                    : "Adicionar item"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AssetRow({
  asset,
  managedPhoto,
  view,
  powerNames,
  alternateBaseName,
  alternatePoints,
  campaignCharge,
  pricing,
  issues,
  onEdit,
  onRemove,
  readOnly = false,
  removeDisabled = false,
}: {
  asset: CharacterAsset;
  managedPhoto?: string;
  view: InventoryView;
  powerNames: ReadonlyMap<string, string>;
  alternateBaseName?: string;
  alternatePoints?: number;
  campaignCharge?: InventoryCampaignCharge;
  pricing?: AssetPricingDiagnosis;
  issues?: readonly string[];
  onEdit: (trigger: HTMLElement) => void;
  onRemove: () => void;
  readOnly?: boolean;
  removeDisabled?: boolean;
}) {
  const catalogSource = parseEquipmentCatalogSource(asset.catalogSource);
  const source = catalogSource && readEquipmentCatalogEntry(catalogSource.id);
  const linkedPowers = (asset.linkedPowerIds ?? []).map(
    (powerId) => powerNames.get(powerId) ?? powerId,
  );

  return (
    <article className={view === "cards" ? "rounded-md border p-3" : "p-3"}>
      <div
        className={
          view === "cards"
            ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"
            : "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 md:grid-cols-[minmax(0,1fr)_5rem_8rem] md:items-center"
        }
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <InventoryImage
            url={managedPhoto ?? asset.imageUrl}
            managed={Boolean(managedPhoto)}
            className={view === "cards" ? "size-11 sm:size-14" : "size-9"}
          >
            {asset.kind === "device" ? (
              <Cpu className="size-4" />
            ) : (
              <Wrench className="size-4" />
            )}
          </InventoryImage>
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-medium">{asset.name}</h3>
            {catalogSource && (
              <p className="break-words text-xs text-muted-foreground" title={source?.version === catalogSource.version ? source?.name : undefined}>
                Derivado do catálogo v{catalogSource.version}
              </p>
            )}
            {asset.alternateEquipment && (
              <p className="break-words text-xs text-muted-foreground">
                {asset.alternateEquipment.label}{alternatePoints === undefined
                  ? " · grupo não confirmado" : asset.alternateEquipment.baseAssetId === asset.id ? " · item-base" : " · opção"}
              </p>
            )}
            {asset.notes && (
              <p className="line-clamp-1 break-words text-xs text-muted-foreground">
                {asset.notes}
              </p>
            )}
          </div>
        </div>
        <span className="shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground"
          title={alternatePoints === undefined ? undefined : `No grupo: ${alternatePoints} PE. Integral: ${asset.pointCost} PE.`}>
          {alternatePoints ?? campaignCharge?.points ?? asset.pointCost} {asset.kind === "device" ? "PP" : "PE"}
        </span>
        {readOnly ? (
          <span className={`col-span-2 w-fit rounded-full border px-2 py-1 text-xs text-muted-foreground ${view === "table" ? "md:col-span-1" : ""}`}>
            Gerenciado pela campanha
          </span>
        ) : (
          <div className={`col-span-2 flex justify-end gap-1 ${view === "table" ? "md:col-span-1" : ""}`}>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 md:size-9"
              onClick={(event) => onEdit(event.currentTarget)}
              aria-label={`Editar ${asset.name}`}
            >
              <Pencil aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 md:size-9"
              onClick={onRemove}
              disabled={removeDisabled}
              title={
                asset.alternateEquipment ? "Retire o item do grupo antes de removê-lo."
                  : removeDisabled ? "Remova os veículos alternativos vinculados antes do veículo-base." : undefined
              }
              aria-label={`Remover ${asset.name}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      {pricing || issues?.length || asset.notes ||
      asset.descriptors?.length ||
      asset.profile ||
      asset.alternateVehicle ||
      linkedPowers.length ||
      asset.campaignVehicleContribution ||
      asset.campaignVehicleCostShare ? (
        <details className="mt-1 pl-1">
          <summary className="w-fit cursor-pointer py-1 text-xs text-muted-foreground">
            Detalhes<span className="sr-only"> de {asset.name}</span>
          </summary>
          <InventoryCostDetails asset={asset} pricing={pricing} issues={issues}
            alternatePoints={alternatePoints} campaignCharge={campaignCharge} campaignManaged={readOnly} sourceName={source?.version === catalogSource?.version ? source?.name : undefined} />
          {asset.descriptors && asset.descriptors.length > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              {asset.descriptors.join(" · ")}
            </p>
          )}
          {asset.profile?.kind === "vehicle" && (
            <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
              <CarFront className="size-4" aria-hidden="true" />
              Veículo · {asset.profile.size} · modos:{" "}
              {asset.profile.speed.map((movement) => movement.mode).join(", ")}
            </p>
          )}
          {asset.alternateVehicle && (
            <p className="mt-2 text-sm text-muted-foreground">
              Veículo alternativo de{" "}
              {alternateBaseName ?? "veículo-base indisponível"} · custo normal{" "}
              {asset.alternateVehicle.fullPointCost} EP
            </p>
          )}
          {asset.profile?.kind === "headquarters" && (
            <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
              <Building2 className="size-4" aria-hidden="true" />
              Quartel-general · {asset.profile.size} · Toughness{" "}
              {asset.profile.toughness}
            </p>
          )}
          {linkedPowers.length > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">
              Poderes: {linkedPowers.join(", ")}
            </p>
          )}
          {asset.notes && (
            <p className="mt-2 whitespace-pre-wrap break-words text-sm">
              {asset.notes}
            </p>
          )}
        </details>
      ) : null}
    </article>
  );
}

function VehicleProfileFields({
  profile,
  onChange,
  onSizeChange,
  onAddMovement,
  beforePoints,
  onAdopt,
  canStartSample,
}: {
  profile: VehicleProfileDraft;
  onChange: (
    updater: (profile: VehicleProfileDraft) => VehicleProfileDraft,
  ) => void;
  onSizeChange: (size: EquipmentVehicleSize) => void;
  onAddMovement: () => void;
  beforePoints: number;
  onAdopt: (draft: VehicleProfileDraft) => void;
  canStartSample: boolean;
}) {
  const vehicle = buildVehicleProfile(profile);
  const structured = profile.construction;
  const validModes = VEHICLE_MOVEMENT_MODES.filter(({ value }) => !structured || Object.hasOwn(VEHICLE_MOVEMENT_EFFECTS, value));
  const quote = quoteVehicleConstruction(vehicle);
  const draftPreview = structured ? undefined : previewLegacyVehicleConstruction({
    id: "vehicle-preview", kind: "equipment", name: "Prévia", pointCost: beforePoints, profile: vehicle,
  });
  return (
    <div className="space-y-3">
      {structured && canStartSample && (
        <label className="grid gap-1 text-sm">
          Modelos estruturados
          <NativeSelect value="" onChange={(event) => {
            const sample = event.target.value;
            if (sample === "ground" || sample === "amphibious" || sample === "air")
              onAdopt(createStructuredVehicleProfileDraft(sample));
          }}>
            <option value="" disabled>Selecionar modelo</option>
            <option value="ground">Terrestre básico</option>
            <option value="amphibious">Anfíbio de treino</option>
            <option value="air">Aéreo de treino</option>
          </NativeSelect>
        </label>
      )}
      {draftPreview && (
        <details className="space-y-2 rounded-md border p-3 text-sm">
          <summary className="cursor-pointer">Simular migração sem salvar</summary>
          <p>Nenhuma imagem, posição, ficha ou contribuição muda nesta prévia.</p>
          {draftPreview.quote.status === "priced" && draftPreview.profile ? <>
            <p>PE informado no rascunho: {draftPreview.beforePoints}. Cálculo estruturado: {draftPreview.quote.points} PE.</p>
            <Button type="button" variant="outline" onClick={() => { if (draftPreview.profile) onAdopt(vehicleProfileToDraft(draftPreview.profile)); }}>
              Usar no rascunho
            </Button>
          </> : <p>{draftPreview.quote.status === "unsupported" ? VEHICLE_CONSTRUCTION_ISSUES[draftPreview.quote.reason] : "Perfil não disponível para migração."}</p>}
        </details>
      )}
      {structured && <div className="space-y-2 rounded-md border p-3 text-sm">
        <p className="font-medium">Construção estruturada</p>
        <p className="text-muted-foreground">Base e compra de penalidades: Handbook pp. 221–222. Defesa não fica positiva. Os modos usam o deslocamento do veículo, não a velocidade do piloto.</p>
        <Label htmlFor="vehicle-mode-billing">Custo dos modos de movimento</Label>
        <NativeSelect id="vehicle-mode-billing" value={structured.movementBilling} onChange={(event) => {
          const movementBilling = event.target.value === "independent" ? "independent" : "alternate";
          onChange((previous) => previous.construction ? { ...previous, construction: { ...previous.construction, movementBilling } } : previous);
        }}>
          <option value="alternate">Principal + alternativos</option>
          <option value="independent">Todos a custo integral</option>
        </NativeSelect>
        <p className="text-xs text-muted-foreground">{structured.movementBilling === "alternate"
          ? "Pague o modo mais caro + 1 PE por modo alternativo."
          : "Pague o custo integral de cada modo."}</p>
        {quote.status === "priced" && <div role="status" className="space-y-1">
          <p className="font-medium">Total: {quote.points} PE</p>
          <p>Tamanho {quote.size} + Força {quote.strength} + Defesa {quote.defense} + Resistência {quote.toughness}</p>
          {quote.movements.map((row) => <p key={row.mode}>
            {VEHICLE_MOVEMENT_EFFECTS[row.mode].label}: efeito {row.rank}, velocidade {row.effectiveRank}, {row.chargedPoints} PE
          </p>)}
          {!!quote.features.length && <p>Opcionais pagos: {quote.features.reduce((sum, row) => sum + row.points, 0)} PE.</p>}
          {quote.specialEffectPoints > 0 && <p>Efeito montado do Midnight: {quote.specialEffectPoints} PE.</p>}
        </div>}
        {quote.status === "unsupported" && <p role="status">{VEHICLE_CONSTRUCTION_ISSUES[quote.reason]}</p>}
      </div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vehicle-size">Size</Label>
          <NativeSelect
            id="vehicle-size"
            value={profile.size}
            onChange={(event) =>
              onSizeChange(event.target.value as EquipmentVehicleSize)
            }
            className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
          >
            {VEHICLE_SIZE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <VehicleNumberField
          id="vehicle-strength"
          label="Strength"
          value={profile.strength}
          onChange={(value) =>
            onChange((previous) => ({ ...previous, strength: value }))
          }
        />
        <VehicleNumberField
          id="vehicle-defense"
          label="Defense"
          value={profile.defense}
          onChange={(value) =>
            onChange((previous) => ({ ...previous, defense: value }))
          }
        />
        <VehicleNumberField
          id="vehicle-toughness"
          label="Toughness"
          value={profile.toughness}
          onChange={(value) =>
            onChange((previous) => ({ ...previous, toughness: value }))
          }
        />
        <div className="space-y-2">
          <Label htmlFor="vehicle-passenger-capacity">
            Passageiros (além do operador)
          </Label>
          <Input
            id="vehicle-passenger-capacity"
            type="number"
            min="0"
            step="1"
            value={profile.passengerCapacity ?? ""}
            onChange={(event) =>
              onChange((previous) => ({
                ...previous,
                passengerCapacity: event.target.value,
              }))
            }
            placeholder="Não informado"
          />
          <p className="text-xs text-muted-foreground">
            Informe a lotação manualmente; o Handbook não define capacidade por
            tamanho.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="vehicle-mounted-affliction">
          Graduação da Aflição montada (opcional)
        </Label>
        <Input
          id="vehicle-mounted-affliction"
          type="number"
          min="1"
          step="1"
          value={profile.mountedAfflictionRank ?? ""}
          onChange={(event) =>
            onChange((previous) => ({
              ...previous,
              mountedAfflictionRank: event.target.value,
            }))
          }
          placeholder="Sem arma montada"
        />
        <p className="text-xs text-muted-foreground">
          Arma de contato contra Fortitude (tonto, atordoado, incapacitado): 1
          ponto de equipamento por graduação, somado ao custo do veículo
          terrestre sem extras.
        </p>
      </div>

      <fieldset className="space-y-2 rounded-md border p-3">
        <legend className="px-1 text-sm font-medium">Speed</legend>
        {profile.speed.map((movement, index) => (
          <div
            key={`${movement.mode}-${index}`}
            className="grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_7rem_auto]"
          >
            <NativeSelect
              aria-label={`Modo de movimento ${index + 1}`}
              value={movement.mode}
              onChange={(event) => {
                const mode = event.target.value as EquipmentVehicleMovementMode;
                const spec = structured ? VEHICLE_MOVEMENT_EFFECTS[mode as keyof typeof VEHICLE_MOVEMENT_EFFECTS] : undefined;
                onChange((previous) => ({ ...previous, speed: previous.speed.map((entry, entryIndex) =>
                  entryIndex !== index ? entry : { ...entry, mode,
                    ...(spec ? { effectId: spec.effectId, rank: String(Math.max(Number(entry.rank) || 0, spec.minimum)) } : {}),
                  }) }));
              }}
              className="border-input bg-background h-9 rounded-md border px-3 text-sm"
            >
              {validModes.map((option) => (
                <option key={option.value} value={option.value} disabled={option.value !== movement.mode &&
                  profile.speed.some((existing) => existing.mode === option.value)}>
                  {option.label}
                </option>
              ))}
            </NativeSelect>
            <Input
              aria-label={`Efeito de movimento ${index + 1}`}
              value={movement.effectId}
              readOnly={!!structured}
              onChange={(event) =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.map((entry, entryIndex) =>
                    entryIndex === index
                      ? { ...entry, effectId: event.target.value }
                      : entry,
                  ),
                }))
              }
              placeholder="ID do efeito"
            />
            <Input
              aria-label={`Grau de movimento ${index + 1}`}
              type="number"
              min="0"
              step="1"
              value={movement.rank}
              onChange={(event) =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.map((entry, entryIndex) =>
                    entryIndex === index
                      ? { ...entry, rank: event.target.value }
                      : entry,
                  ),
                }))
              }
              placeholder="Grau"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={profile.speed.length === 1}
              onClick={() =>
                onChange((previous) => ({
                  ...previous,
                  speed: previous.speed.filter(
                    (_, entryIndex) => entryIndex !== index,
                  ),
                }))
              }
              aria-label={`Remover modo de movimento ${index + 1}`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={onAddMovement} disabled={profile.speed.length >= validModes.length}>
          <Plus aria-hidden="true" /> Adicionar modo
        </Button>
      </fieldset>

      {structured && (
        <fieldset className="space-y-2 rounded-md border p-3">
          <legend className="px-1 text-sm font-medium">Opcionais com custo</legend>
          {Object.entries(VEHICLE_CONSTRUCTION_FEATURES).map(([rawId, spec]) => {
            const id = rawId as VehicleConstructionFeatureId;
            const enabled = structured.features.find((item) => item.id === id);
            const update = (rank?: number) => onChange((previous) => previous.construction ? {
              ...previous, construction: { ...previous.construction, features: [
                ...previous.construction.features.filter((entry) => entry.id !== id),
                ...(rank === undefined ? [] : [{ id, rank }]),
              ] },
            } : previous);
            return <div key={id} className="space-y-1">
              <label className="flex items-center gap-2 text-sm min-h-11">
                <Checkbox checked={!!enabled} onCheckedChange={(checked) => update(checked === true ? 1 : undefined)} />
                {spec.label} · {spec.resolution === "automatic" ? "usa as ações existentes" : "assistido pelo mestre"}
              </label>
              {enabled && spec.maxRank > 1 && <Input type="number" min={1} max={spec.maxRank} step={1}
                value={enabled.rank || ""} aria-label={`Graduação: ${spec.label}`}
                onChange={(event) => update(Number(event.target.value))} />}
            </div>;
          })}
        </fieldset>
      )}
      <div className="space-y-2">
        <Label htmlFor="vehicle-features">{structured ? "Descrição de outros opcionais (sem efeito automático)" : "Features"}</Label>
        <Input
          id="vehicle-features"
          value={profile.features}
          onChange={(event) =>
            onChange((previous) => ({
              ...previous,
              features: event.target.value,
            }))
          }
          placeholder="Separe por vírgulas"
        />
      </div>
    </div>
  );
}

function VehicleNumberField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        step="1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function FieldError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

function createClientAssetId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
