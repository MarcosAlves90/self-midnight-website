"use client";

import { memo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useAdmin } from "@/contexts/AdminContext";
import Link from "next/link";
import { FolderOpen, Plus, Swords } from "lucide-react";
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
import { LoadingContent } from "@/components/ui/loading-content";
import { CharacterCardSkeleton } from "@/components/pages/gallery/character-card-skeleton";
import { CharacterCard } from "@/components/pages/gallery/character-card";
import cardStyles from "@/components/pages/gallery/character-card.module.css";
import { QuickActionLink } from "@/components/pages/dashboard/dashboard-cards";
import { useDashboardRecentCharacters } from "@/components/pages/dashboard/use-dashboard-recent-characters";

export default function DashboardPage() {
  const { user, isAdmin, loading } = useAuth();
  const { activeContextId } = useAdmin();
  return <DashboardContent key={JSON.stringify([user?.uid, isAdmin, activeContextId])} creationPending={loading || !user || !activeContextId} />;
}

function DashboardContent({ creationPending }: { creationPending: boolean }) {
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
        description="Abra uma ficha ou entre em uma mesa."
        actions={
          <>
            <Button
              type="button"
              disabled={creationPending}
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
        <div className="grid gap-2 @lg/main:gap-4">
          <QuickActionLink
            href="/dashboard/mesas"
            icon={<Swords aria-hidden="true" />}
            title="Mesas"
            description="Crie um mapa ou entre em uma mesa compartilhada."
          />
        </div>
      </section>

      {(!error || isLoading || characters.length > 0) && (
        <Card className="@container min-w-0" aria-labelledby="dashboard-recent">
          <CardHeader className="px-3 sm:px-6">
            <CardTitle>
              <h2 id="dashboard-recent">Fichas recentes</h2>
            </CardTitle>
            <CardDescription>
              Continue de onde parou ou abra a galeria.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-3 sm:px-6">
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
      <LoadingContent label="Carregando fichas">
        <div className={cardStyles.recentGrid}>
          {[1, 2, 3].map((i) => <CharacterCardSkeleton key={i} />)}
        </div>
      </LoadingContent>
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
    <div className={cardStyles.recentGrid}>
      {characters.map((char) => {
        const folderHidden = folderVisibility.isHidden(char.folderId ?? null);

        return (
          <CharacterCard
            key={char.id}
            character={char}
            onSelect={() => onSelect(char)}
            onDelete={() => onDelete(char.id)}
            isDeleting={deletingId === char.id}
            canToggleAdminHidden={false}
            hiddenByFolder={folderHidden}
          />
        );
      })}
    </div>
  );
});
