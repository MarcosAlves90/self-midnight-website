export type AdminUsersLoadState = "idle" | "loading" | "loaded" | "failed";

type AutoLoadAdminUsersInput = {
  isAdminMode: boolean;
  isLocalMode: boolean;
  userCount: number;
  loadState: AdminUsersLoadState;
};

export function shouldAutoLoadAdminUsers({
  isAdminMode,
  isLocalMode,
  userCount,
  loadState,
}: AutoLoadAdminUsersInput): boolean {
  return !isLocalMode && isAdminMode && userCount === 0 && loadState === "idle";
}
