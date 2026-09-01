"use client";
import { AuthProvider } from "./AuthContext";

/**
 * O provider de autenticação é necessário também nas páginas públicas de
 * login/cadastro, mas os providers de ficha só são necessários no dashboard.
 * Mantê-los separados evita inicializar listeners e serviços do Firestore em
 * todas as rotas públicas.
 */
export function RootProviders({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
