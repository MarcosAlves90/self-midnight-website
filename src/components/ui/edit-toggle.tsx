"use client";

import { Lock, LockOpen } from "lucide-react";
import { IconActionButton } from "@/components/ui/icon-action-button";

interface EditToggleProps {
  isActive: boolean;
  onToggle: () => void;
  activeTitle?: string;
  inactiveTitle?: string;
  className?: string;
  label?: string;
}

export function EditToggle({
  isActive,
  onToggle,
  activeTitle = "Trancar Modificações",
  inactiveTitle = "Hackear Sistema",
  className,
  label = inactiveTitle,
}: EditToggleProps) {
  return (
    <IconActionButton
      icon={isActive ? LockOpen : Lock}
      label={isActive ? activeTitle : inactiveTitle}
      aria-label={label}
      aria-pressed={isActive}
      onClick={onToggle}
      className={className}
    />
  );
}
