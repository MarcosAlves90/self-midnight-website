"use client";

import * as React from "react";
import { getClientAuth } from "@/lib/firebase-auth";
import { isLocalMode } from "@/lib/runtime-mode";
import { extractEncounterRolesFromClaims } from "@/modules/encounter-state/application/encounter-authorization-claims";
import type { User } from "firebase/auth";
import { onAuthStateChanged, signOut as firebaseSignOut } from "firebase/auth";

type AuthContextValue = {
  user: User | null;
  isAdmin: boolean;
  encounterRoles: readonly string[];
  loading: boolean;
  signOut: () => Promise<void>;
  refreshUser: () => void;
};

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined,
);

// Usuário efêmero para desenvolvimento local. Ele não é enviado ao Firebase.
const LOCAL_USER = {
  uid: "local-user",
  email: "local@midnight.test",
  displayName: "Usuário Local",
  photoURL: null,
  emailVerified: true,
} as unknown as User;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null);
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [encounterRoles, setEncounterRoles] = React.useState<readonly string[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (isLocalMode) {
      setUser(LOCAL_USER);
      // O modo local representa um ambiente de desenvolvimento isolado; o
      // usuário único recebe a capacidade de admin para exercitar fluxos que
      // exigem publicação, como encontros, sem Firebase.
      setIsAdmin(true);
      setEncounterRoles([]);
      setLoading(false);
      return;
    }

    const auth = getClientAuth();
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);

      if (u) {
        // Sincroniza perfil em background
        import("@/services/user-service")
          .then(({ UserService }) => UserService.syncUserProfile(u))
          .catch(console.error);

        // Verifica claims de admin (forçando refresh para detectar mudanças imediatas)
        try {
          const token = await u.getIdTokenResult(true);
          setIsAdmin(!!token.claims.admin);
          setEncounterRoles(extractEncounterRolesFromClaims(token.claims));
        } catch (err) {
          console.error("Erro ao verificar claims de admin:", err);
          setIsAdmin(false);
          setEncounterRoles([]);
        }
      } else {
        setIsAdmin(false);
        setEncounterRoles([]);
      }

      setLoading(false);
    });
    return () => unsub();
  }, []);

  async function signOut() {
    try {
      // Clear character-related data from localStorage
      const keysToClear = [
        "midnight-current-character-id",
        "midnight-current-character-owner-id",
        "midnight-identity",
        "midnight-attributes",
        "midnight-skills",
        "midnight-status",
        "midnight-powers",
        "customDescriptors",
      ];

      keysToClear.forEach((key) => {
        try {
          localStorage.removeItem(key);
        } catch {}
      });

      // Clear character document cache from localStorage
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith("midnight-current-character-doc:")) {
            localStorage.removeItem(key);
          }
        }
      } catch {}
    } catch (err) {
      console.error("Error clearing localStorage on signOut:", err);
    }

    if (isLocalMode) return;

    const auth = getClientAuth();
    await firebaseSignOut(auth);
  }

  function refreshUser() {
    if (isLocalMode) {
      setUser({ ...LOCAL_USER } as User);
      return;
    }

    const auth = getClientAuth();
    const current = auth.currentUser;
    // Forçar nova referência para garantir que React detecte a mudança
    setUser(current ? ({ ...current } as User) : null);
  }

  return (
    <AuthContext.Provider
      value={{ user, isAdmin, encounterRoles, loading, signOut, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
