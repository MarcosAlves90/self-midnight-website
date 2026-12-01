"use client";

import { memo } from "react";
import Link from "next/link";
import { FolderOpen, Plus, Store, Swords, UsersRound } from "lucide-react";
import { CAMPAIGNS_PATH } from "@/lib/campaign-route";
import type { CharacterDocument } from "@/lib/types/character";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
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
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="dashboard-shortcuts">
        <h2 id="dashboard-shortcuts" className="sr-only">
          Atalhos
        </h2>
        <div className="grid grid-cols-2 gap-2 [&>*:last-child]:col-span-2 @min-[20rem]/main:grid-cols-3 @min-[20rem]/main:[&>*:last-child]:col-span-1 @lg/main:gap-4">
          <QuickActionLink
            href="/dashboard/encontro"
            icon={<Swords aria-hidden="true" />}
            title="Encontros"
            description="Organize a iniciativa e jogue no mapa."
          />
          <QuickActionLink
            href={CAMPAIGNS_PATH}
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

      {(!error || isLoading || characters.length > 0) && (
        <Card className="@container min-w-0" aria-labelledby="dashboard-recent">
          <CardHeader>
            <CardTitle>
              <h2 id="dashboard-recent">Fichas recentes</h2>
            </CardTitle>
            <CardDescription>
              Continue de onde parou ou abra a galeria.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RecentCharactersList
              isLoading={isLoading}
              characters={characters}
              folderVisibility={folderVisibility}
              onSelect={handleSelectCharacter}
              onDelete={handleDeleteCharacter}
              deletingId={deletingId}
            />
          </CardContent>
        </Card>
      )}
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
        className="grid grid-cols-1 justify-start gap-4 @min-[22rem]:grid-cols-2 @min-[36rem]:grid-cols-3 @min-[48rem]:grid-cols-[repeat(3,minmax(0,17rem))]"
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
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Você ainda não tem fichas</EmptyTitle>
          <EmptyDescription>
            Crie uma ficha para começar. Ela aparecerá aqui quando for salva.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid grid-cols-1 justify-start gap-4 @min-[22rem]:grid-cols-2 @min-[36rem]:grid-cols-3 @min-[48rem]:grid-cols-[repeat(3,minmax(0,17rem))]">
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
