export type DashboardPageKind =
  | "base"
  | "individual"
  | "status"
  | "skills"
  | "inventory"
  | "encounter";

export function getDashboardPageKind(pathname: string): DashboardPageKind {
  if (/\/personagem\/individual(?:\/|$)/.test(pathname)) {
    return "individual";
  }

  if (/\/personagem\/status(?:\/|$)/.test(pathname)) {
    return "status";
  }

  if (/\/personagem\/skills(?:\/|$)/.test(pathname)) {
    return "skills";
  }

  if (/\/personagem\/inventario(?:\/|$)/.test(pathname)) {
    return "inventory";
  }

  if (/\/personagem\/encontro(?:\/|$)/.test(pathname)) {
    return "encounter";
  }

  return "base";
}
