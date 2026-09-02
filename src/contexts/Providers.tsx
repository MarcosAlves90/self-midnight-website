"use client";
import { AuthProvider } from "./AuthContext";

/**
 * Autenticação só é montada nas rotas que precisam dela. Isso mantém o shell
 * público, incluindo a landing page, livre do runtime do Firebase.
 */
export function AuthProviders({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
