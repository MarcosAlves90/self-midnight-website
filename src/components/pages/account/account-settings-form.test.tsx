// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AccountSettingsForm from "./account-settings-form";

// The shared setup copies navigator and omits jsdom's prototype getter.
vi.hoisted(() => {
  const original = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...original,
      userAgent: "Node.js",
      get locks() {
        return original.locks;
      },
    },
    configurable: true,
  });
});

const mock = vi.hoisted(() => ({
  contextUser: {
    uid: "test-user",
    email: "fixture@example.test",
    displayName: "Nome de teste",
    emailVerified: true,
    providerData: [{ providerId: "password" }],
    getIdToken: vi.fn(),
  },
  currentUser: null as { uid: string } | null,
  local: false,
  refreshUser: vi.fn(),
  reauthenticate: vi.fn(),
  updatePassword: vi.fn(),
  updateProfile: vi.fn(),
  credential: vi.fn(),
  getClientAuth: vi.fn(),
  authSuccess: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mock.contextUser, refreshUser: mock.refreshUser }),
}));
vi.mock("@/hooks/use-avatar-upload", () => ({
  useAvatarUpload: () => ({ uploading: false }),
}));
vi.mock("@/lib/firebase-auth", () => ({ getClientAuth: mock.getClientAuth }));
vi.mock("@/lib/runtime-mode", () => ({
  get isLocalMode() {
    return mock.local;
  },
}));
vi.mock("@/lib/toast", () => ({
  authError: vi.fn(),
  authInfo: vi.fn(),
  authSuccess: mock.authSuccess,
}));
vi.mock("firebase/auth", () => ({
  EmailAuthProvider: { PROVIDER_ID: "password", credential: mock.credential },
  reauthenticateWithCredential: mock.reauthenticate,
  updatePassword: mock.updatePassword,
  updateProfile: mock.updateProfile,
  sendEmailVerification: vi.fn(),
}));

function submitPassword() {
  fireEvent.change(screen.getByLabelText("Senha Atual"), {
    target: { value: "actual-test-value" },
  });
  for (const label of ["Nova Senha", "Confirmar Nova Senha"]) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), {
      target: { value: "New!fixture-2026" },
    });
  }
  fireEvent.submit(
    screen.getByRole("form", { name: "Formulário de atualização de senha" }),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.resetAllMocks();
  mock.contextUser.providerData = [{ providerId: "password" }];
  mock.currentUser = mock.contextUser;
  mock.local = false;
  mock.getClientAuth.mockImplementation(() => ({
    currentUser: mock.currentUser,
  }));
  mock.credential.mockReturnValue("fake-credential");
});

describe("segurança da conta", () => {
  it("aguarda reautenticação, anuncia o progresso e depois limpa as senhas", async () => {
    let finishReauth!: () => void;
    mock.reauthenticate.mockReturnValue(
      new Promise<void>((resolve) => {
        finishReauth = resolve;
      }),
    );

    render(<AccountSettingsForm />);
    submitPassword();

    expect(mock.credential).toHaveBeenCalledWith(
      "fixture@example.test",
      "actual-test-value",
    );
    expect(mock.reauthenticate).toHaveBeenCalledWith(
      mock.contextUser,
      "fake-credential",
    );
    expect(mock.updatePassword).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Atualizando senha...");
    expect(
      (
        screen.getByRole("button", {
          name: "Atualizando senha...",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    await act(async () => finishReauth());

    expect(mock.updatePassword).toHaveBeenCalledWith(
      mock.contextUser,
      "New!fixture-2026",
    );
    expect(screen.getByRole("status").textContent).toBe(
      "Senha atualizada com sucesso!",
    );
    for (const label of ["Senha Atual", "Nova Senha", "Confirmar Nova Senha"]) {
      expect(
        (screen.getByLabelText(label, { exact: true }) as HTMLInputElement)
          .value,
      ).toBe("");
    }
  });

  it("não altera a senha diante de credencial inválida nem exibe erro bruto", async () => {
    mock.reauthenticate.mockRejectedValue({
      code: "auth/invalid-credential",
      message: "raw-firebase-error-with-metadata",
    });
    render(<AccountSettingsForm />);
    submitPassword();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "A senha atual está incorreta.",
      ),
    );
    expect(mock.updatePassword).not.toHaveBeenCalled();
    expect(screen.queryByText(/raw-firebase-error/)).toBeNull();
  });

  it("pede login novamente quando a sessão já terminou", async () => {
    mock.currentUser = null;
    render(<AccountSettingsForm />);
    submitPassword();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/sessão expirou/i),
    );
    expect(mock.reauthenticate).not.toHaveBeenCalled();
    expect(mock.updatePassword).not.toHaveBeenCalled();
  });

  it("pede login novamente se o Firebase rejeitar a sessão após a reautenticação", async () => {
    mock.updatePassword.mockRejectedValue({
      code: "auth/requires-recent-login",
    });
    render(<AccountSettingsForm />);
    submitPassword();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/sessão expirou/i),
    );
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("não altera a senha se a conta ativa mudar durante a confirmação", async () => {
    mock.reauthenticate.mockImplementation(async () => {
      mock.currentUser = { uid: "other-test-user" };
    });
    render(<AccountSettingsForm />);
    submitPassword();

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/sessão expirou/i),
    );
    expect(mock.updatePassword).not.toHaveBeenCalled();
  });

  it("explica a indisponibilidade no modo local sem acessar o Firebase", () => {
    mock.local = true;
    render(<AccountSettingsForm />);
    expect(screen.queryByLabelText("Senha Atual")).toBeNull();
    expect(screen.getByText(/não está disponível no modo local/)).toBeTruthy();
    expect(mock.getClientAuth).not.toHaveBeenCalled();
  });

  it("não pede senha do usuário de outro provedor", () => {
    mock.contextUser.providerData = [{ providerId: "google.com" }];
    render(<AccountSettingsForm />);
    expect(screen.queryByLabelText("Senha Atual")).toBeNull();
    expect(screen.getByText(/gerencie a senha por lá/)).toBeTruthy();
    expect(mock.getClientAuth).not.toHaveBeenCalled();
  });

  it("continua salvando o perfil sem exigir senha", async () => {
    render(<AccountSettingsForm />);
    fireEvent.change(screen.getByLabelText("Nome de Exibição"), {
      target: { value: "Outro nome" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar Alterações" }));

    expect(mock.updateProfile).toHaveBeenCalledWith(mock.contextUser, {
      displayName: "Outro nome",
    });
    await waitFor(() => expect(mock.refreshUser).toHaveBeenCalledOnce());
    expect(mock.authSuccess).toHaveBeenCalledWith(
      "Perfil atualizado com sucesso!",
    );
    expect(mock.reauthenticate).not.toHaveBeenCalled();
  });
});

describe("verificação de exclusão", () => {
  it("requires exact typed intent and shows the queued receipt without claiming completion", async () => {
    const receipt = "1d04fed0-45a6-46b3-abd7-b8ddafcb4c18";
    mock.contextUser.getIdToken.mockResolvedValue("test-fresh-token");
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ status: "accepted", receipt }), { status: 202 });
      }
      return new Response(JSON.stringify({ status: "available" }));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<AccountSettingsForm />);
    fireEvent.click(await screen.findByRole("button", { name: "Solicitar exclusão" }));
    const submit = screen.getByRole("button", { name: "Excluir com senha" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("Senha atual", { exact: true }), {
      target: { value: "fixture-password" },
    });
    fireEvent.change(screen.getByLabelText("Digite EXCLUIR para confirmar"), { target: { value: "excluir" } });
    expect(submit.disabled).toBe(true);
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    fireEvent.change(screen.getByLabelText("Digite EXCLUIR para confirmar"), { target: { value: "EXCLUIR" } });
    fireEvent.click(submit);
    expect(await screen.findByText(receipt)).toBeTruthy();
    expect(screen.getByText(/ainda está em processamento/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/account/erasure", expect.objectContaining({
      method: "POST",
      headers: { Authorization: "Bearer test-fresh-token", "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: "EXCLUIR" }),
    }));
    expect(screen.queryByText(/exclusão concluída/i)).toBeNull();
  });


  it("confirms identity through the settings UI without claiming or starting deletion", async () => {
    mock.contextUser.getIdToken.mockResolvedValue("new-id-token");
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(
      url === "/api/account/erasure"
        ? { status: "execution-unavailable" }
        : { status: "blocked-last-game-master", requestCreated: false },
    )));
    vi.stubGlobal("fetch", fetchMock);
    render(<AccountSettingsForm />);

    fireEvent.click(
      screen.getByRole("button", { name: "Verificar conta para exclusão" }),
    );
    expect(screen.getByText(/não apaga dados e não agenda/)).toBeTruthy();
    fireEvent.change(
      screen.getByLabelText("Senha atual para verificar a conta"),
      { target: { value: "only-test-credential" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Confirmar com senha" }),
    );

    await waitFor(() =>
      expect(screen.getByText(/último mestre de uma campanha/)).toBeTruthy(),
    );
    expect(mock.contextUser.getIdToken).toHaveBeenCalledWith(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/account/erasure-preflight", {
      method: "POST",
      headers: { Authorization: "Bearer new-id-token" },
      cache: "no-store",
    });
    expect(mock.authSuccess).not.toHaveBeenCalled();
    expect(
      (
        screen.getByLabelText(
          "Senha atual para verificar a conta",
        ) as HTMLInputElement
      ).value,
    ).toBe("");
    expect(screen.queryByText(/conta excluída/i)).toBeNull();
  });

  it("will not open or contact Firebase in local mode", () => {
    mock.local = true;
    render(<AccountSettingsForm />);
    expect(
      (
        screen.getByRole("button", {
          name: "Verificar conta para exclusão",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(mock.getClientAuth).not.toHaveBeenCalled();
  });
});
