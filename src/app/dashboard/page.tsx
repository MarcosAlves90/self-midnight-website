"use client";

import { memo } from "react";
import Link from "next/link";
import { FolderOpen, Plus, Store, Swords, UsersRound } from "lucide-react";
import type { CharacterDocument } from "@/lib/types/character";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { CharacterCard } from "@/components/pages/gallery/character-card";
import { QuickActionLink } from "@/components/pages/dashboard/dashboard-cards";
import { useDashboardRecentCharacters } from "@/components/pages/dashboard/use-dashboard-recent-characters";

export default function DashboardPage() {
  const {
    characters,
    isLoading,
    error,
    openNewCharacterDialog,
    deletingId,
    handleSelectCharacter,
    handleDeleteCharacter,
    folderVisibility,
  } = useDashboardRecentCharacters();

  return (
    <div className="space-y-6 pb-8">
      <PageHeading
        id="dashboard-heading"
        status="MidNight"
        title="Visão geral"
        description="Abra uma ficha, prepare um encontro ou organize sua campanha."
        actions={
          <>
            <Button
              type="button"
              onClick={openNewCharacterDialog}
              className="min-h-11"
            >
              <Plus aria-hidden="true" /> Nova ficha
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/dashboard/galeria">
                <FolderOpen aria-hidden="true" /> Galeria
              </Link>
            </Button>
          </>
        }
      />
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section
          className="@container min-w-0 space-y-4"
          aria-labelledby="dashboard-recent"
        >
          <h2 id="dashboard-recent" className="text-lg font-semibold">
            Fichas recentes
          </h2>
          {error && !isLoading && characters.length === 0 ? null : (
            <RecentCharactersList
              isLoading={isLoading}
              characters={characters}
              folderVisibility={folderVisibility}
              onSelect={handleSelectCharacter}
              onDelete={handleDeleteCharacter}
              deletingId={deletingId}
            />
          )}
        </section>

        <section
          className="min-w-0 space-y-4"
          aria-labelledby="dashboard-shortcuts"
        >
          <h2 id="dashboard-shortcuts" className="text-lg font-semibold">
            Atalhos
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <QuickActionLink
              href="/dashboard/personagem/encontro"
              icon={<Swords aria-hidden="true" />}
              title="Encontros"
              description="Organize a iniciativa e jogue no mapa."
            />
            <QuickActionLink
              href="/campaigns"
              icon={<UsersRound aria-hidden="true" />}
              title="Campanhas"
              description="Gerencie o grupo e seus veículos."
            />
            <QuickActionLink
              href="/dashboard/loja"
              icon={<Store aria-hidden="true" />}
              title="Loja"
              description="Consulte equipamentos e serviços."
            />
          </div>
        </section>
      </div>
    </div>
  );
}

interface RecentCharactersListProps {
  isLoading: boolean;
  characters: CharacterDocument[];
  folderVisibility: {
    isHidden: (id: string | null | undefined) => boolean;
  };
  onSelect: (char: CharacterDocument) => void;
  onDelete: (id: string) => void;
  deletingId: string | null;
}

const RecentCharactersList = memo(function RecentCharactersList({
  isLoading,
  characters,
  folderVisibility,
  onSelect,
  onDelete,
  deletingId,
}: RecentCharactersListProps) {
  if (isLoading) {
    return (
      <div
        aria-label="Carregando fichas"
        role="status"
        className="grid grid-cols-2 gap-4 @min-[32rem]:grid-cols-3"
      >
        {[1, 2, 3].map((i) => (
          <div key={i} className="overflow-hidden rounded-xl border">
            <Skeleton className="aspect-square w-full rounded-none" />
            <div className="space-y-3 p-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (characters.length === 0) {
    return (
      <Card className="items-start gap-1 border-dashed p-5">
        <h3 className="text-base font-semibold">Você ainda não tem fichas</h3>
        <p className="text-sm text-muted-foreground">
          Crie uma ficha para começar. Ela aparecerá aqui quando for salva.
        </p>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 @min-[32rem]:grid-cols-3">
      {characters.map((char) => {
        const folderHidden = folderVisibility.isHidden(char.folderId ?? null);
        const isHiddenEffective = Boolean(char.adminHidden || folderHidden);
        const hiddenLabel = char.adminHidden
          ? "Oculta p/ admins"
          : folderHidden
            ? "Oculta pela pasta"
            : null;

        return (
          <CharacterCard
            key={char.id}
            character={char}
            onSelect={() => onSelect(char)}
            onDelete={() => onDelete(char.id)}
            isDeleting={deletingId === char.id}
            canToggleAdminHidden={false}
            hiddenLabel={hiddenLabel}
            isHiddenEffective={isHiddenEffective}
          />
        );
      })}
    </div>
  );
});
