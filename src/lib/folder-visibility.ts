import type { Folder } from "@/lib/types/character";

type VisibilityFolder = Pick<Folder, "id" | "parentId" | "adminHidden">;

type VisibilityResult = {
  hiddenIds: Set<string>;
  hiddenByAncestorIds: Set<string>;
  isHidden: (id: string | null | undefined) => boolean;
  isHiddenByAncestor: (id: string | null | undefined) => boolean;
};

export function buildFolderVisibility(folders: readonly VisibilityFolder[]): VisibilityResult {
  const childrenMap = new Map<string | null, VisibilityFolder[]>();
  const hiddenIds = new Set<string>();
  const hiddenByAncestorIds = new Set<string>();

  folders.forEach((folder) => {
    const parentId = folder.parentId ?? null;
    const list = childrenMap.get(parentId) ?? [];
    list.push(folder);
    childrenMap.set(parentId, list);
    if (folder.adminHidden) hiddenIds.add(folder.id);
  });

  const queue: string[] = Array.from(hiddenIds);
  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId) continue;
    const children = childrenMap.get(currentId) ?? [];
    children.forEach((child) => {
      if (!hiddenIds.has(child.id)) {
        hiddenIds.add(child.id);
        hiddenByAncestorIds.add(child.id);
        queue.push(child.id);
      }
    });
  }

  return {
    hiddenIds,
    hiddenByAncestorIds,
    isHidden: (id) => (id ? hiddenIds.has(id) : false),
    isHiddenByAncestor: (id) => (id ? hiddenByAncestorIds.has(id) : false),
  };
}
