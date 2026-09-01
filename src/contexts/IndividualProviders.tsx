"use client";

import { IdentityProvider } from "./IdentityContext";

export function IndividualProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return <IdentityProvider>{children}</IdentityProvider>;
}
