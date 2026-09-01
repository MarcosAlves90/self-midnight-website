export type DashboardPageKind = "base" | "individual" | "status" | "skills";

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

  return "base";
}
