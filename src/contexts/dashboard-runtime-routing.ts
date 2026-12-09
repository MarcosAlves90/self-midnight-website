export type DashboardPageKind =
  | "base"
  | "individual"
  | "status"
  | "inventory"
  | "encounter";

export function getDashboardPageKind(pathname: string): DashboardPageKind {
  const [, dashboard, section] = pathname.split("/");
  if (dashboard !== "dashboard") return "base";

  switch (section) {
    case "individual":
    case "status":
      return section;
    case "inventario":
      return "inventory";
    case "mesas":
    case "encontro":
      return "encounter";
    default:
      return "base";
  }
}
