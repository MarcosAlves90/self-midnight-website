"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const ToastContainer = dynamic(
  () =>
    import("react-toastify").then((module) => module.ToastContainer),
  { ssr: false, loading: () => null },
);

export function AppToastContainer() {
  const pathname = usePathname() || "";
  const needsToasts =
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/dashboard");

  if (!needsToasts) return null;

  return <ToastContainer limit={5} />;
}
