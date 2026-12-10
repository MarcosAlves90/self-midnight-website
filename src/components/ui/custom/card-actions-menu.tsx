"use client";

import type { ReactNode } from "react";
import { Loader2, MoreVertical } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export interface CardAction {
  id: string;
  label: string;
  badge?: string;
  icon: LucideIcon;
  onSelect?: () => void;
  submenu?: CardAction[];
  destructive?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
}

type MenuEvent = { stopPropagation: () => void };
type ActionMenuKind = "dropdown" | "context";

const stopPropagation = (event: MenuEvent) => event.stopPropagation();

function runAction(action?: () => void) {
  return (event: MenuEvent) => {
    stopPropagation(event);
    action?.();
  };
}

function ActionIcon({ action }: { action: CardAction }) {
  const Icon = action.icon;

  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "size-4 shrink-0",
        action.destructive ? "text-destructive" : "text-primary",
      )}
    />
  );
}

function ActionLabel({ action }: { action: CardAction }) {
  return <>
    <span className="min-w-0 flex-1 break-words">{action.label}</span>
    {action.badge && (
      <span className="shrink-0 rounded border border-primary/45 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
        {action.badge}
      </span>
    )}
  </>;
}

export function ActionMenuItems({
  actions,
  title,
  kind,
  showTitle = true,
}: {
  actions: CardAction[];
  title: string;
  kind: ActionMenuKind;
  showTitle?: boolean;
}) {
  const items = actions.map((action) => (
    <ActionMenuItem key={action.id} action={action} kind={kind} />
  ));

  if (kind === "dropdown") {
    return (
      <>
        {showTitle ? (
          <DropdownMenuLabel className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </DropdownMenuLabel>
        ) : null}
        {items}
      </>
    );
  }

  return (
    <>
      {showTitle ? (
        <ContextMenuLabel className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </ContextMenuLabel>
      ) : null}
      {items}
    </>
  );
}

function ActionMenuItem({
  action,
  kind,
}: {
  action: CardAction;
  kind: ActionMenuKind;
}) {
  if (action.submenu) {
    const label = <><ActionIcon action={action} /><ActionLabel action={action} /></>;
    if (kind === "dropdown") {
      return (
        <>
          {action.separatorBefore && <DropdownMenuSeparator />}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="pointer-coarse:min-h-11"
              onPointerDown={stopPropagation} onClick={stopPropagation}>
              {label}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-56 max-w-[calc(100vw-1.5rem)] overflow-y-auto">
              <ActionMenuItems actions={action.submenu} title={action.label} kind={kind} showTitle={false} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </>
      );
    }

    return (
      <>
        {action.separatorBefore && <ContextMenuSeparator />}
        <ContextMenuSub>
          <ContextMenuSubTrigger className="pointer-coarse:min-h-11"
            onPointerDown={stopPropagation} onClick={stopPropagation}>
            {label}
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="max-h-[var(--radix-context-menu-content-available-height)] w-56 max-w-[calc(100vw-1.5rem)] overflow-y-auto">
            <ActionMenuItems actions={action.submenu} title={action.label} kind={kind} showTitle={false} />
          </ContextMenuSubContent>
        </ContextMenuSub>
      </>
    );
  }

  const content = (
    <>
      <ActionIcon action={action} />
      <ActionLabel action={action} />
    </>
  );
  const onSelect = runAction(action.onSelect);
  const className = cn(
    "cursor-pointer gap-2 py-2 pointer-coarse:min-h-11",
    action.destructive &&
      "text-destructive focus:bg-destructive/10 focus:text-destructive",
  );

  if (kind === "dropdown") {
    const item = (
      <DropdownMenuItem
        disabled={action.disabled}
        variant={action.destructive ? "destructive" : "default"}
        className={className}
        onPointerDown={stopPropagation}
        onClick={stopPropagation}
        onSelect={onSelect}
      >
        {content}
      </DropdownMenuItem>
    );

    return action.separatorBefore ? (
      <>
        <DropdownMenuSeparator />
        {item}
      </>
    ) : (
      item
    );
  }

  const item = (
    <ContextMenuItem
      disabled={action.disabled}
      variant={action.destructive ? "destructive" : "default"}
      className={className}
      onPointerDown={stopPropagation}
      onClick={stopPropagation}
      onSelect={onSelect}
    >
      {content}
    </ContextMenuItem>
  );

  return action.separatorBefore ? (
    <>
      <ContextMenuSeparator />
      {item}
    </>
  ) : (
    item
  );
}

export function CardActionsMenu({
  children,
  title,
  actions,
  modal = true,
  disabled = false,
  open, onOpenChange, onCloseAutoFocus,
}: {
  children: ReactNode;
  title: string;
  actions: CardAction[];
  modal?: boolean;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <ContextMenu modal={modal} open={open} onOpenChange={onOpenChange}>
      <ContextMenuTrigger asChild disabled={disabled}>{children}</ContextMenuTrigger>
      {!disabled && open !== false && (
        <ContextMenuContent className="w-56 p-1.5" onCloseAutoFocus={onCloseAutoFocus}>
          <ActionMenuItems actions={actions} title={title} kind="context" />
        </ContextMenuContent>
      )}
    </ContextMenu>
  );
}

export function CardActionsButton({
  menuTitle,
  ariaLabel,
  actions,
  isBusy = false,
  className,
  open, onOpenChange, onCloseAutoFocus,
}: {
  menuTitle: string;
  ariaLabel: string;
  actions: CardAction[];
  isBusy?: boolean;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn("h-8 w-8 rounded-full opacity-100 transition-opacity hover:bg-muted/80 sm:opacity-0 sm:group-hover:opacity-100 data-[state=open]:opacity-100 shrink-0", className)}
          aria-label={ariaLabel}
          data-card-actions-trigger="true"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          {isBusy ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <MoreVertical className="size-4 text-muted-foreground" />
          )}
        </Button>
      </DropdownMenuTrigger>
      {open !== false && <DropdownMenuContent onCloseAutoFocus={onCloseAutoFocus} align="end" className="w-56 p-1.5">
        <ActionMenuItems actions={actions} title={menuTitle} kind="dropdown" />
      </DropdownMenuContent>}
    </DropdownMenu>
  );
}
