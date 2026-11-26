import { isRemovableModifier } from "@/modules/powers/domain/power-cost";
import { mergeOpaqueExtensions } from "./opaque-extensions";
import type { CharacterDocument, Folder, Skill } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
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

interface PowerCounters {
  power: number;
  effect: number;
  modifier: number;
  modifierInstance: number;
}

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
    modifierInstance: 0,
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
  const powerIdMap = new Map<string, string>();
  const powers = character.powers.map((power) =>
    rekeyPower(power, counters, powerIdMap),
  );

  return {
    ...(character.folderId && folderKeys.has(character.folderId)
      ? { folderKey: folderKeys.get(character.folderId) }
      : {}),
    identity: {
      ...identity,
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
    advantages: structuredClone(character.advantages ?? []),
    ...(character.assets === undefined
      ? {}
      : {
          assets: structuredClone(character.assets).map((asset) => ({
            ...asset,
            ...(asset.linkedPowerIds === undefined
              ? {}
              : {
                  linkedPowerIds: asset.linkedPowerIds.map(
                    (powerId) => powerIdMap.get(powerId) ?? powerId,
                  ),
                }),
          })),
        }),
    ...(character.constructProfile === undefined
      ? {}
      : { constructProfile: structuredClone(character.constructProfile) }),
    status: { ...character.status },
    ...(character.defenses ? { defenses: { ...character.defenses } } : {}),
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

function rekeyPower(
  power: Power,
  counters: PowerCounters,
  powerIdMap: Map<string, string>,
): Power {
  const clonedPower = structuredClone(power);
  const originalPowerId = clonedPower.id;
  const effectKeys = new Map<string, string>();

  delete clonedPower.image;
  clonedPower.id = `power-${++counters.power}`;
  powerIdMap.set(originalPowerId, clonedPower.id);
  clonedPower.effects = clonedPower.effects.map((effect) => {
    const key = `effect-${++counters.effect}`;
    effectKeys.set(effect.id, key);
    return { ...effect, id: key };
  });
  clonedPower.modifiers = clonedPower.modifiers.map((modifier) => {
    const key = isRemovableModifier(modifier)
      ? modifier.modifierId
      : `modifier-${++counters.modifier}`;
    return {
      ...modifier,
      id: `modifier-instance-${++counters.modifierInstance}`,
      modifierId: key,
      ...(modifier.appliesTo === undefined
        ? {}
        : {
            appliesTo: modifier.appliesTo.map(
              (effectId) => effectKeys.get(effectId) ?? effectId,
            ),
          }),
      modifier: {
        ...modifier.modifier,
        id: key,
        ...(modifier.modifier.appliesTo === undefined
          ? {}
          : {
              appliesTo: modifier.modifier.appliesTo.map(
                (effectId) => effectKeys.get(effectId) ?? effectId,
              ),
            }),
      },
    };
  });
  if (clonedPower.effectOptions) {
    clonedPower.effectOptions = Object.fromEntries(
      Object.entries(clonedPower.effectOptions).map(([effectId, options]) => [
        effectKeys.get(effectId) ?? effectId,
        options,
      ]),
    );
  }
  clonedPower.alternatives = clonedPower.alternatives?.map((alternative) =>
    rekeyPower(alternative, counters, powerIdMap),
  );

  return clonedPower;
}
