"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useCharacter } from "@/contexts/CharacterContext";

interface NavigationEntry {
  title: string;
  url: string;
  icon?: LucideIcon;
  items?: { title: string; url: string; characterScoped?: boolean }[];
}

export function NavMain({
  items,
  isLoading,
}: {
  items: NavigationEntry[];
  isLoading?: boolean;
}) {
  const pathname = usePathname();
  const { selectedCharacter } = useCharacter();
  const { isMobile, setOpenMobile, state, setOpen } = useSidebar();
  const closeMobileMenu = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Navegação</SidebarGroupLabel>
      <nav aria-label="Navegação principal">
        <SidebarMenu>
          {isLoading
            ? [1, 2, 3, 4].map((key) => (
                <SidebarMenuItem key={key}>
                  <Skeleton className="h-9 w-full" />
                </SidebarMenuItem>
              ))
            : items.map((item) => {
                const Icon = item.icon;
                if (!item.items?.length) {
                  const active = pathname === item.url;
                  return (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        tooltip={item.title}
                        isActive={active}
                        className="min-h-10 group-data-[collapsible=icon]:min-h-0"
                      >
                        <Link
                          href={item.url}
                          aria-current={active ? "page" : undefined}
                          onNavigate={closeMobileMenu}
                        >
                          {Icon && <Icon aria-hidden="true" />}
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }
                return (
                  <Collapsible
                    key={item.url}
                    asChild
                    defaultOpen
                    className="group/collapsible"
                  >
                    <SidebarMenuItem>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton
                          tooltip={item.title}
                          className="min-h-10 group-data-[collapsible=icon]:min-h-0"
                          onClick={(event) => {
                            if (!isMobile && state === "collapsed") {
                              event.preventDefault();
                              setOpen(true);
                            }
                          }}
                        >
                          {Icon && <Icon aria-hidden="true" />}
                          <span>{item.title}</span>
                          <ChevronRight
                            className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90"
                            aria-hidden="true"
                          />
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          {item.items.map((child) => {
                            const href =
                              child.characterScoped && selectedCharacter
                                ? child.url + "/" + selectedCharacter.id
                                : child.url;
                            const active =
                              pathname === child.url ||
                              (child.characterScoped &&
                                pathname.startsWith(child.url + "/"));
                            return (
                              <SidebarMenuSubItem key={child.url}>
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={active}
                                  className="min-h-10"
                                >
                                  <Link
                                    href={href}
                                    aria-current={active ? "page" : undefined}
                                    onNavigate={closeMobileMenu}
                                  >
                                    <span>{child.title}</span>
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            );
                          })}
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </Collapsible>
                );
              })}
        </SidebarMenu>
      </nav>
    </SidebarGroup>
  );
}
