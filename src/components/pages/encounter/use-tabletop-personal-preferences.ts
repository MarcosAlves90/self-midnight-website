"use client";

import { getAuth } from "firebase/auth";
import { useEffect, useRef, useState } from "react";
import { parseTabletopPersonalPreferences, type TabletopPersonalPreferences } from "@/lib/tabletop-personal-preference-values";

type View = {
  uid: string;
  value?: TabletopPersonalPreferences;
  pending?: boolean;
  saving?: boolean;
  error?: string;
};
type AccountRequest = {
  uid: string;
  refresh: () => void;
  read?: AbortController;
  save?: AbortController;
};

async function requestPreference(uid: string, signal: AbortSignal, show?: boolean) {
  const auth = getAuth();
  const account = auth.currentUser;
  if (account?.uid !== uid) throw new Error("Sua sessão mudou. Acesse sua conta novamente.");
  const token = await account.getIdToken();
  if (signal.aborted || auth.currentUser?.uid !== uid)
    throw new Error("Sua sessão mudou. Acesse sua conta novamente.");
  const response = await fetch("/api/account/tabletop-preferences", {
    method: show === undefined ? "GET" : "PATCH",
    signal, cache: "no-store",
    headers: { Authorization: "Bearer " + token, ...(show === undefined ? {} : { "Content-Type": "application/json" }) },
    body: show === undefined ? undefined : JSON.stringify({ showObjectActionButtons: show }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof data?.message === "string" ? data.message : "Não foi possível acessar suas preferências.");
  const preferences = parseTabletopPersonalPreferences(data);
  if (!preferences) throw new Error("Não foi possível confirmar suas preferências.");
  if (signal.aborted || auth.currentUser?.uid !== uid)
    throw new Error("Sua sessão mudou. Acesse sua conta novamente.");
  return preferences;
}

export function useTabletopPersonalPreferences(uid: string | undefined) {
  const [state, setState] = useState<View>();
  const current = useRef<AccountRequest | null>(null);

  useEffect(() => {
    if (!uid) return;
    const account: AccountRequest = { uid, refresh };
    current.current = account;
    function refresh() {
      if (account.save || current.current !== account) return;
      account.read?.abort();
      const read = new AbortController();
      account.read = read;
      void requestPreference(account.uid, read.signal).then((value) => {
        if (current.current === account && !read.signal.aborted) setState({ uid: account.uid, value });
      }, (cause: unknown) => {
        if (current.current === account && !read.signal.aborted) setState((prior) => ({
          uid: account.uid, value: prior?.uid === account.uid ? prior.value : undefined,
          error: cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Não foi possível carregar suas preferências.",
        }));
      });
    }
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      account.read?.abort();
      account.save?.abort();
      if (current.current === account) current.current = null;
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [uid]);

  const view = uid && state?.uid === uid ? state : undefined;
  async function change(enabled: boolean) {
    const account = current.current;
    const previous = view?.value;
    if (!account || account.uid !== uid || !previous || account.save || previous.showObjectActionButtons === enabled) return;
    account.read?.abort();
    const save = new AbortController();
    account.save = save;
    setState({ uid: account.uid, value: previous, pending: enabled, saving: true });
    try {
      const value = await requestPreference(account.uid, save.signal, enabled);
      if (current.current === account && !save.signal.aborted) setState({ uid: account.uid, value });
    } catch (cause) {
      if (current.current === account && !save.signal.aborted) setState({ uid: account.uid, value: previous,
        error: cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "Não foi possível salvar sua preferência." });
    } finally {
      if (account.save === save) account.save = undefined;
    }
  }

  return {
    loading: !!uid && !view,
    value: view?.value,
    saving: view?.saving ?? false,
    error: view?.error,
    // Keep the legacy affordance visible until a preference is authorized.
    showObjectActionButtons: view?.pending ?? view?.value?.showObjectActionButtons ?? true,
    change,
    retry: () => current.current?.uid === uid && current.current?.refresh(),
  };
}
