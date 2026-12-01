"use client";

import { useState } from "react";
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

interface NavigationChild {
  title: string;
  url: string;
  characterScoped?: boolean;
}

type NavigationEntry = { title: string; icon?: LucideIcon } & (
  | { url: string; items?: never }
  | { items: NavigationChild[]; url?: never }
);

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
                if (!item.items) {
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
                  <NavSection
                    key={item.title}
                    item={item}
                    childrenItems={item.items}
                    pathname={pathname}
                    characterId={selectedCharacter?.id}
                    compact={!isMobile && state === "collapsed"}
                    expandSidebar={() => setOpen(true)}
                    onNavigate={closeMobileMenu}
                  />
                );
              })}
        </SidebarMenu>
      </nav>
    </SidebarGroup>
  );
}

function isCurrentChild(pathname: string, child: NavigationChild) {
  return (
    pathname === child.url ||
    (child.characterScoped === true && pathname.startsWith(child.url + "/"))
  );
}

function NavSection({
  item,
  childrenItems,
  pathname,
  characterId,
  compact,
  expandSidebar,
  onNavigate,
}: {
  item: NavigationEntry;
  childrenItems: NavigationChild[];
  pathname: string;
  characterId?: string;
  compact: boolean;
  expandSidebar: () => void;
  onNavigate: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const { icon: Icon, title } = item;
  const submenuVisible = expanded && !compact;
  const showSectionActive =
    !submenuVisible &&
    childrenItems.some((child) => isCurrentChild(pathname, child));

  return (
    <Collapsible
      asChild
      open={submenuVisible}
      onOpenChange={setExpanded}
      className="group/collapsible"
    >
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton
            tooltip={title}
            isActive={showSectionActive}
            aria-label={
              showSectionActive ? title + " (seção atual)" : undefined
            }
            className="min-h-10 group-data-[collapsible=icon]:min-h-0"
            onClick={(event) => {
              if (compact) {
                event.preventDefault();
                expandSidebar();
              }
            }}
          >
            {Icon && <Icon aria-hidden="true" />}
            <span>{title}</span>
            <ChevronRight
              className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-90"
              aria-hidden="true"
            />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {childrenItems.map((child) => {
              const href =
                child.characterScoped && characterId
                  ? child.url + "/" + characterId
                  : child.url;
              const active = isCurrentChild(pathname, child);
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
                      onNavigate={onNavigate}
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
}
