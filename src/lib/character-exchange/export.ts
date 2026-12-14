import { withoutUntrustedAppearance } from "@/modules/character-card-appearance/domain/appearance-storage-field";
import { createPowerReferences, rekeyPower, rekeyPowerAdvantages, type PowerIdKind } from "./power-keys";
import { mergeOpaqueExtensions } from "./opaque-extensions";
import type { CharacterDocument, Folder, Skill } from "@/lib/types/character";
import {
  CHARACTER_PACK_FORMAT,
  CURRENT_CHARACTER_PACK_VERSION,
} from "./constants";
import type {
  CharacterPack,
  PortableCharacter,
  PortableFolder,
  PortableSkill,
} from "./types";

export interface CharacterPackExportSelection {
  characters: CharacterDocument[];
  folders: Folder[];
  includeAllFolders?: boolean;
}

type PowerCounters = Record<PowerIdKind, number>;

export function selectExportFolders(
  characters: CharacterDocument[],
  folders: Folder[],
  includeAllFolders = false,
): Folder[] {
  const foldersById = new Map(folders.map((folder) => [folder.id, folder]));
  const requiredIds = includeAllFolders
    ? new Set(folders.map((folder) => folder.id))
    : new Set<string>();

  if (!includeAllFolders) {
    for (const character of characters) {
      let folder = character.folderId
        ? foldersById.get(character.folderId)
        : undefined;

      while (folder && !requiredIds.has(folder.id)) {
        requiredIds.add(folder.id);
        folder = folder.parentId ? foldersById.get(folder.parentId) : undefined;
      }
    }
  }

  const selected: Folder[] = [];
  const visited = new Set<string>();
  const visit = (folder: Folder) => {
    if (!requiredIds.has(folder.id) || visited.has(folder.id)) return;
    if (folder.parentId) {
      const parent = foldersById.get(folder.parentId);
      if (parent) visit(parent);
    }
    visited.add(folder.id);
    selected.push(folder);
  };

  for (const folder of folders) visit(folder);
  return selected;
}

export function exportCharacterPack(
  selection: CharacterPackExportSelection,
): CharacterPack {
  if (selection.characters.length === 0) {
    throw new Error("At least one character must be selected for export");
  }

  const selectedFolders = selectExportFolders(
    selection.characters,
    selection.folders,
    selection.includeAllFolders,
  );
  const folderKeys = new Map(
    selectedFolders.map((folder, index) => [folder.id, `folder-${index + 1}`]),
  );
  const counters: PowerCounters = {
    power: 0,
    effect: 0,
    modifier: 0,
    "modifier-instance": 0,
  };

  const extensions = mergeOpaqueExtensions(selection.characters.map((item) => item.packExtensionsJson));
  return {
    format: CHARACTER_PACK_FORMAT,
    ...(extensions === undefined ? {} : { extensions }),
    version: CURRENT_CHARACTER_PACK_VERSION,
    folders: selectedFolders.map(
      (folder): PortableFolder => ({
        key: folderKeys.get(folder.id)!,
        name: folder.name,
        parentKey: folder.parentId
          ? (folderKeys.get(folder.parentId) ?? null)
          : null,
      }),
    ),
    characters: selection.characters.map((character) =>
      exportCharacter(character, folderKeys, counters),
    ),
  };
}

function exportCharacter(
  character: CharacterDocument,
  folderKeys: Map<string, string>,
  counters: PowerCounters,
): PortableCharacter {
  const identity = character.identity;
  const references = createPowerReferences();
  const powers = character.powers.map((power) =>
    rekeyPower(power, (kind) => `${kind}-${++counters[kind]}`, references),
  );

  return {
    ...(character.folderId && folderKeys.has(character.folderId)
      ? { folderKey: folderKeys.get(character.folderId) }
      : {}),
    identity: {
      ...withoutUntrustedAppearance(identity),
      complications: identity.complications.map(
        ({ id: _complicationId, ...complication }) => complication,
      ),
    },
    attributes: Object.fromEntries(
      character.attributes
        .filter((attribute) => attribute.value !== 0)
        .map((attribute) => [attribute.abbreviation, attribute.value]),
    ),
    skills: character.skills.filter(hasPortableSkillData).map(
      (skill): PortableSkill => ({
        id: skill.id,
        value: skill.value ?? 0,
        others: skill.others ?? 0,
        ...(skill.parentId === undefined ? {} : { parentId: skill.parentId }),
        ...(skill.specialization === undefined
          ? {}
          : { specialization: skill.specialization }),
      }),
    ),
    powers,
    advantages: rekeyPowerAdvantages(character.advantages ?? [], references),
    ...(character.assets === undefined
      ? {}
      : {
          assets: structuredClone(character.assets).map((asset) => ({
            ...asset,
            ...(asset.linkedPowerIds === undefined
              ? {}
              : {
                  linkedPowerIds: asset.linkedPowerIds.map(
                    (powerId) => references.powerIds.get(powerId) ?? powerId,
                  ),
                }),
          })),
        }),
    ...(character.constructProfile === undefined
      ? {}
      : { constructProfile: structuredClone(character.constructProfile) }),
    status: { ...character.status },
    ...(character.defenses ? { defenses: {
      ...character.defenses,
      ...(character.defenses.manualBonuses ? { manualBonuses: { ...character.defenses.manualBonuses } } : {}),
    } } : {}),
    customDescriptors: [...character.customDescriptors],
  };
}

function hasPortableSkillData(skill: Skill): boolean {
  return (
    (skill.value ?? 0) !== 0 ||
    (skill.others ?? 0) !== 0 ||
    skill.specialization !== undefined
  );
}
