"use client";

import { useId, useRef, useState } from "react";
import {
  ChevronRight,
  Ellipsis,
  Shield,
  ShieldCheck,
  Snowflake,
  Trash2,
  UserRound,
  UsersRound,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useAdmin } from "@/contexts/AdminContext";
import { toast } from "@/lib/toast";
import type { UserProfile } from "@/services/user-service";

interface AdminUserListProps {
  users: UserProfile[];
  onUserClick: (userId: string) => void;
}

function AdminAccountCard({
  user,
  onUserClick,
}: {
  user: UserProfile;
  onUserClick: AdminUserListProps["onUserClick"];
}) {
  const { updateUserSettings, deleteUser } = useAdmin();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const actionsRef = useRef<HTMLButtonElement>(null);
  const openingDelete = useRef(false);
  const detailsId = useId();
  const name = user.displayName || user.email || "Sem nome";

  const updateSettings = async (
    data: { isAdmin: boolean } | { disabled: boolean },
    success: string,
    error: string,
  ) => {
    setPending(true);
    try {
      await updateUserSettings(user.id, data);
      toast.success(success);
    } catch {
      toast.error(error);
    } finally {
      setPending(false);
    }
  };

  const confirmDelete = async () => {
    setPending(true);
    try {
      await deleteUser(user.id);
      setDeleteOpen(false);
      toast.success("Usuário excluído com sucesso");
    } catch {
      toast.error("Erro ao excluir usuário");
    } finally {
      setPending(false);
    }
  };

  return (
    <Card className="relative h-full min-w-0 flex-row items-start gap-2 p-2 pl-3 sm:pl-4">
      <Button
        type="button"
        variant="ghost"
        className="grid h-auto min-h-11 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-start justify-start gap-3 whitespace-normal px-2 py-3 text-left sm:px-3"
        onClick={() => onUserClick(user.id)}
        aria-label={`Abrir fichas de ${name}`}
        aria-describedby={detailsId}
      >
        <Avatar className="mt-0.5 size-9">
          {user.photoURL && (
            <AvatarImage
              src={user.photoURL}
              alt=""
              referrerPolicy="no-referrer"
            />
          )}
          <AvatarFallback>
            <UserRound
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
          </AvatarFallback>
        </Avatar>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="wrap-anywhere font-semibold leading-snug">
            {name}
          </span>
          <span id={detailsId} className="flex min-w-0 flex-col gap-1">
            {user.displayName && user.email && (
              <span className="wrap-anywhere font-normal text-muted-foreground">
                {user.email}
              </span>
            )}
            <span className="text-xs font-normal text-muted-foreground">
              ID: {user.id.slice(0, 8)}
            </span>
            {(user.isAdmin || user.disabled) && (
              <span className="mt-1 flex flex-wrap gap-1.5">
                {user.isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-0.5 text-xs text-primary">
                    <ShieldCheck aria-hidden="true" className="size-3" />
                    Admin
                  </span>
                )}
                {user.disabled && (
                  <span className="inline-flex items-center gap-1 rounded-md border bg-muted px-1.5 py-0.5 text-xs text-foreground">
                    <Snowflake aria-hidden="true" className="size-3" />
                    Suspensa
                  </span>
                )}
              </span>
            )}
          </span>
        </span>
        <ChevronRight
          className="mt-0.5 size-4 text-muted-foreground"
          aria-hidden="true"
        />
      </Button>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={actionsRef}
            type="button"
            variant="ghost"
            size="toolbar-icon"
            aria-label={`Ações de ${name}`}
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-48"
          onCloseAutoFocus={(event) => {
            if (openingDelete.current) {
              event.preventDefault();
              openingDelete.current = false;
            }
          }}
        >
          <DropdownMenuLabel>Ações da conta</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pending}
            onSelect={() =>
              void updateSettings(
                { isAdmin: !user.isAdmin },
                user.isAdmin
                  ? "Privilégios de admin removidos"
                  : "Usuário agora é admin",
                "Erro ao atualizar privilégios",
              )
            }
          >
            {user.isAdmin ? <Shield /> : <ShieldCheck />}
            {user.isAdmin ? "Remover admin" : "Tornar admin"}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={pending}
            onSelect={() =>
              void updateSettings(
                { disabled: !user.disabled },
                user.disabled ? "Conta descongelada" : "Conta congelada",
                "Erro ao alterar status da conta",
              )
            }
          >
            <Snowflake />
            {user.disabled ? "Descongelar conta" : "Congelar conta"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={pending}
            onSelect={() => {
              openingDelete.current = true;
              setDeleteOpen(true);
            }}
          >
            <Trash2 />
            Excluir conta
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!pending) setDeleteOpen(open);
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            const trigger = actionsRef.current;
            if (trigger?.isConnected) {
              event.preventDefault();
              trigger.focus();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir conta?</AlertDialogTitle>
            <AlertDialogDescription className="wrap-anywhere">
              A conta de {name} será excluída permanentemente. Esta ação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={() => void confirmDelete()}
            >
              {pending ? "Excluindo…" : "Excluir conta"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export function AdminUserList({ users, onUserClick }: AdminUserListProps) {
  if (users.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersRound aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Nenhuma conta encontrada</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ul
      aria-label="Contas de usuários"
      className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3"
    >
      {users.map((user) => (
        <li key={user.id} className="min-w-0">
          <AdminAccountCard user={user} onUserClick={onUserClick} />
        </li>
      ))}
    </ul>
  );
}
