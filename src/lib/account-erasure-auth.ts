import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  type User,
} from "firebase/auth";
import type { AccountErasurePreflightStatus } from "./account-erasure-preflight";

export type AccountErasureMethod = "password" | "google";

export function getAccountErasureMethods(
  user: User | null,
): AccountErasureMethod[] {
  if (!user) return [];
  const providers =
    user.providerData?.map(({ providerId }) => providerId) ?? [];
  return [
    ...(user.email && providers.includes("password")
      ? ["password" as const]
      : []),
    ...(providers.includes("google.com") ? ["google" as const] : []),
  ];
}

export type AccountErasureClientResult =
  | { ok: true; status: AccountErasurePreflightStatus }
  | { ok: false; message: string };

const expired = "Sua sessão mudou ou expirou. Entre novamente para continuar.";
const unavailable =
  "Não foi possível verificar sua conta agora. Nenhum dado foi excluído.";

function messageForAuthError(error: unknown): string {
  const code =
    error && typeof error === "object" && "code" in error ? error.code : null;
  switch (code) {
    case "auth/wrong-password":
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
      return "Não foi possível confirmar suas credenciais.";
    case "auth/user-mismatch":
      return "Selecione a mesma conta que está conectada no MidNight.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "A confirmação foi cancelada.";
    case "auth/popup-blocked":
      return "Permita a janela de confirmação do Google para continuar.";
    case "auth/multi-factor-auth-required":
      return "Esta tela não conclui a autenticação em duas etapas. Nenhum dado foi excluído.";
    default:
      return unavailable;
  }
}

export async function verifyAccountErasurePreflight(
  getCurrentUser: () => User | null,
  expectedUid: string,
  method: AccountErasureMethod,
  password: string,
): Promise<AccountErasureClientResult> {
  try {
    const current = getCurrentUser();
    if (!current || current.uid !== expectedUid)
      return { ok: false, message: expired };
    if (!getAccountErasureMethods(current).includes(method))
      return {
        ok: false,
        message:
          "Essa forma de confirmação não está disponível para sua conta.",
      };

    if (method === "password" && current.email) {
      if (!password) return { ok: false, message: "Digite a senha atual." };
      await reauthenticateWithCredential(
        current,
        EmailAuthProvider.credential(current.email, password),
      );
    } else {
      await reauthenticateWithPopup(current, new GoogleAuthProvider());
    }

    if (getCurrentUser() !== current) return { ok: false, message: expired };
    const token = await current.getIdToken(true);
    if (getCurrentUser() !== current) return { ok: false, message: expired };

    const response = await fetch("/api/account/erasure-preflight", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (getCurrentUser() !== current || response.status === 401)
      return { ok: false, message: expired };
    if (!response.ok) return { ok: false, message: unavailable };
    const result = (await response.json()) as {
      status?: unknown;
      requestCreated?: unknown;
    };
    if (getCurrentUser() !== current) return { ok: false, message: expired };
    if (
      result.requestCreated !== false ||
      (result.status !== "blocked-privileged" &&
        result.status !== "blocked-last-game-master" &&
        result.status !== "execution-unavailable")
    )
      return { ok: false, message: unavailable };
    return { ok: true, status: result.status };
  } catch (error) {
    return { ok: false, message: messageForAuthError(error) };
  }
}
