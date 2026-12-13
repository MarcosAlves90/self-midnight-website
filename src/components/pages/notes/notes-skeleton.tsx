import { FolderPlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GalleryLayout } from "@/components/ui/custom/gallery-layout";
import { LoadingContent } from "@/components/ui/loading-content";
import { Skeleton } from "@/components/ui/skeleton";

export const NOTES_GRID_CLASS =
  "grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4";

const noop = () => {};

export function NotesSkeleton({
  characterName,
}: { characterName?: string } = {}) {
  return (
    <GalleryLayout
      title="Anotações"
      description={
        characterName ? (
          `Notas de ${characterName}`
        ) : (
          <Skeleton className="my-0.5 h-4 w-48 max-w-full" />
        )
      }
      searchPlaceholder="Pesquisar em notas..."
      searchQuery=""
      onSearchChange={noop}
      currentFolderId={null}
      folderPath={[]}
      onFolderClick={noop}
      controlsPending
      actions={
        <>
          <Button disabled variant="outline" size="sm" className="min-h-11">
            <FolderPlus className="mr-2 size-4" aria-hidden="true" /> Nova pasta
          </Button>
          <Button disabled size="sm" className="min-h-11">
            <Plus className="mr-2 size-4" aria-hidden="true" /> Nova nota
          </Button>
        </>
      }
    >
      <LoadingContent label="Carregando anotações">
        <div className={NOTES_GRID_CLASS}>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="min-w-0 space-y-3 rounded-xl border bg-card p-3"
            >
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="mt-6 h-3 w-1/3" />
            </div>
          ))}
        </div>
      </LoadingContent>
    </GalleryLayout>
  );
}
