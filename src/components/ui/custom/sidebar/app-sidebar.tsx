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
  { title: "Encontros", url: "/dashboard/personagem/encontro", icon: Swords },
  { title: "Campanhas", url: "/campaigns", icon: UsersRound },
  { title: "Loja", url: "/dashboard/loja", icon: Store },
  {
    title: "Personagem",
    url: "/dashboard/personagem",
    icon: VenetianMask,
    items: [
      { title: "Visão da ficha", url: "/dashboard/personagem" },
      {
        title: "Identidade",
        url: "/dashboard/personagem/individual",
        characterScoped: true,
      },
      {
        title: "Status",
        url: "/dashboard/personagem/status",
        characterScoped: true,
      },
      { title: "Perícias", url: "/dashboard/personagem/skills" },
      {
        title: "Inventário",
        url: "/dashboard/personagem/inventario",
        characterScoped: true,
      },
      { title: "Anotações", url: "/dashboard/personagem/anotacoes" },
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
