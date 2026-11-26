import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  type User,
} from "firebase/auth";

const expiredSession =
  "Sua sessão expirou. Entre novamente para alterar a senha.";

export function canChangeAccountPassword(user: User | null): boolean {
  return Boolean(
    user?.email &&
    user.providerData?.some(
      ({ providerId }) => providerId === EmailAuthProvider.PROVIDER_ID,
    ),
  );
}

// Exponha somente mensagens controladas pela aplicação. Nunca encaminhe o
// erro bruto do SDK, pois ele pode conter metadados da credencial.
function passwordErrorMessage(
  error: unknown,
  reauthenticated: boolean,
): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;

  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
      return reauthenticated ? expiredSession : "A senha atual está incorreta.";
    case "auth/requires-recent-login":
    case "auth/user-token-expired":
    case "auth/invalid-user-token":
    case "auth/user-disabled":
    case "auth/user-not-found":
    case "auth/user-mismatch":
      return expiredSession;
    case "auth/weak-password":
    case "auth/password-does-not-meet-requirements":
      return "A nova senha não atende aos requisitos de segurança da conta.";
    case "auth/too-many-requests":
      return "Muitas tentativas. Aguarde antes de tentar novamente.";
    case "auth/network-request-failed":
      return "Não foi possível conectar. Verifique sua conexão e tente novamente.";
    case "auth/multi-factor-auth-required":
      return "Esta tela não conclui a verificação em duas etapas. Use a recuperação de senha na tela de login.";
    default:
      return "Não foi possível alterar a senha. Tente novamente.";
  }
}

type PasswordChangeResult = { ok: true } | { ok: false; message: string };

export async function changeAccountPassword(
  getCurrentUser: () => User | null,
  expectedUid: string,
  currentPassword: string,
  newPassword: string,
): Promise<PasswordChangeResult> {
  let reauthenticated = false;

  try {
    const current = getCurrentUser();
    if (!current || current.uid !== expectedUid) {
      return { ok: false, message: expiredSession };
    }
    if (!current.email || !canChangeAccountPassword(current)) {
      return {
        ok: false,
        message: "Esta conta não usa uma senha do MidNight.",
      };
    }

    // Confirme a senha atual mesmo se o Firebase ainda considerar a sessão
    // recente; não inicie uma sessão nova nem altere o provedor de login.
    const credential = EmailAuthProvider.credential(
      current.email,
      currentPassword,
    );
    await reauthenticateWithCredential(current, credential);
    reauthenticated = true;

    if (getCurrentUser() !== current) {
      return { ok: false, message: expiredSession };
    }

    await updatePassword(current, newPassword);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: passwordErrorMessage(error, reauthenticated) };
  }
}
