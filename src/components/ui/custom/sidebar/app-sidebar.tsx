"use client";

import * as React from "react";
import {
  FolderOpen,
  House,
  Store,
  Swords,
  UsersRound,
  VenetianMask,
} from "lucide-react";
import { CAMPAIGNS_PATH } from "@/lib/campaign-route";
import { NavMain, NavUser, CharacterSwitcher } from ".";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useAuth } from "@/contexts/AuthContext";

const navMain = [
  { title: "Visão geral", url: "/dashboard", icon: House },
  { title: "Galeria", url: "/dashboard/galeria", icon: FolderOpen },
  { title: "Encontros", url: "/dashboard/encontro", icon: Swords },
  { title: "Campanhas", url: CAMPAIGNS_PATH, icon: UsersRound },
  { title: "Loja", url: "/dashboard/loja", icon: Store },
  {
    title: "Personagem",
    icon: VenetianMask,
    items: [
      {
        title: "Identidade",
        url: "/dashboard/individual",
        characterScoped: true,
      },
      {
        title: "Status",
        url: "/dashboard/status",
        characterScoped: true,
      },
      {
        title: "Inventário",
        url: "/dashboard/inventario",
        characterScoped: true,
      },
      { title: "Anotações", url: "/dashboard/anotacoes" },
    ],
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user, loading } = useAuth();

  const userData = user
    ? {
        name: user.displayName ?? user.email ?? "Usuário",
        email: user.email ?? "",
        avatar: user.photoURL ?? undefined,
      }
    : { name: "Convidado", email: "", avatar: undefined };

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <CharacterSwitcher />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} isLoading={loading} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={userData} isLoading={loading} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
