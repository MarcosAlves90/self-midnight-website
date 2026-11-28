"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { accountErasureReceiptStorageKey } from "@/lib/account-erasure-receipt";
import type { User } from "firebase/auth";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/custom/password-input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getClientAuth } from "@/lib/firebase-auth";
import {
  getAccountErasureMethods,
  requestAccountErasure,
  verifyAccountErasurePreflight,
  type AccountErasureMethod,
} from "@/lib/account-erasure-auth";
import type { AccountErasurePreflightStatus } from "@/lib/account-erasure-preflight";

const outcome: Record<AccountErasurePreflightStatus, string> = {
  "blocked-privileged":
    "Uma função privilegiada impede a exclusão enquanto a responsabilidade não for transferida. Nenhum pedido foi criado.",
  "blocked-last-game-master":
    "Você é o último mestre de uma campanha. Nenhum pedido foi criado; a responsabilidade precisa ser transferida antes da exclusão.",
  "execution-unavailable":
    "Sua identidade foi confirmada. A exclusão ainda não está disponível. Nenhum pedido foi criado e nenhum dado foi apagado.",
};

export function AccountErasurePreflight({
  user,
  local,
}: {
  user: User | null;
  local: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [available, setAvailable] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [receipt, setReceipt] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState(false);
  const [assessment, setAssessment] = useState<AccountErasurePreflightStatus>();
  const [error, setError] = useState("");
  const requestPending = useRef(false);
  const view = useRef(0);
  const methods = local ? [] : getAccountErasureMethods(user);

  useEffect(() => {
    if (local || !user?.uid) return;
    const controller = new AbortController();
    void fetch("/api/account/erasure", { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((result: { status?: unknown } | null) => {
        if (!controller.signal.aborted) setAvailable(result?.status === "available");
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [local, user?.uid]);

  function onOpenChange(next: boolean) {
    view.current += 1;
    setPassword("");
    setConfirmation("");
    setCopied(false);
    setAssessment(undefined);
    setError("");
    setOpen(next);
  }

  async function verify(method: AccountErasureMethod) {
    if (!user || local || requestPending.current || (available && confirmation !== "EXCLUIR")) return;
    requestPending.current = true;
    const requestView = view.current;
    const secret = method === "password" ? password : "";
    setPassword("");
    setPending(true);
    setError("");
    setAssessment(undefined);
    try {
      if (available) {
        const queued = await requestAccountErasure(
          () => getClientAuth().currentUser, user.uid, method, secret, confirmation,
        );
        if (queued.ok) {
          // Persist success even if the sheet closes while Auth is being revoked.
          try { sessionStorage.setItem(accountErasureReceiptStorageKey, queued.receipt); }
          catch { /* The visible receipt is still available to copy. */ }
          setReceipt(queued.receipt);
          setConfirmation("");
        } else if (requestView === view.current) {
          setError(queued.message);
        }
        return;
      }
      const result = await verifyAccountErasurePreflight(
        () => getClientAuth().currentUser,
        user.uid,
        method,
        secret,
      );
      if (requestView !== view.current) return;
      if (result.ok) setAssessment(result.status);
      else setError(result.message);
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  }

  return (
    <Card className="border-0 shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="h-5 w-5" /> Exclusão de conta
        </CardTitle>
        <CardDescription>
          {available
            ? "Solicite a exclusão permanente da sua conta e dos dados privados."
            : "Esta tela verifica sua identidade e os impedimentos já conhecidos."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          {local
            ? "No modo local, não é possível verificar uma conta da nuvem."
            : methods.length === 0
              ? "A confirmação está disponível apenas para contas com senha ou Google."
              : available
                ? "Se o pedido for aceito, a conta e seus dados privados são apagados. O histórico compartilhado elegível é preservado sem identificar você."
                : "A exclusão ainda não é executada por esta tela. Nenhum pedido é enviado ao verificar a conta."}
        </p>
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetTrigger asChild>
            <Button variant="outline" disabled={methods.length === 0}>
              {available ? "Solicitar exclusão" : "Verificar conta para exclusão"}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-full gap-4 overflow-y-auto sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>{available ? "Excluir minha conta" : "Verificar conta para exclusão"}</SheetTitle>
              <SheetDescription>
                {available
                  ? "A exclusão é permanente. Se aceita, a solicitação bloqueia novas alterações e segue em processamento. Guarde o recibo para acompanhar."
                  : "Confirme sua identidade. Esta verificação não apaga dados e não agenda a exclusão."}
              </SheetDescription>
            </SheetHeader>
            {available && !receipt && (
              <div className="space-y-2 px-4">
                <div className="space-y-1 rounded-md border p-3 text-sm text-muted-foreground">
                  <p><strong className="text-foreground">Removido:</strong> acesso, fichas, anotações e imagens vinculadas à sua conta.</p>
                  <p><strong className="text-foreground">Preservado:</strong> histórico compartilhado elegível, sem identificar você.</p>
                </div>
                <Label htmlFor="account-erasure-confirmation">Digite EXCLUIR para confirmar</Label>
                <Input id="account-erasure-confirmation" value={confirmation} disabled={pending}
                  autoComplete="off" onChange={(event) => setConfirmation(event.target.value)} />
              </div>
            )}
            {receipt && (
              <div className="space-y-3 px-4 text-sm" role="status">
                <p>Pedido aceito. A exclusão ainda está em processamento.</p>
                <code className="block select-all break-all rounded-md bg-muted p-2">{receipt}</code>
                <Button type="button" size="sm" variant="outline" onClick={async () => {
                  try { await navigator.clipboard.writeText(receipt); setCopied(true); }
                  catch { setCopied(false); }
                }}>{copied ? "Recibo copiado" : "Copiar recibo"}</Button>
                <Link href="/conta/exclusao" className="block text-primary underline">Consultar recibo</Link>
              </div>
            )}
            {!receipt && methods.includes("password") && (
              <div className="space-y-2 px-4">
                <Label htmlFor="account-erasure-current-password">
                  {available ? "Senha atual" : "Senha atual para verificar a conta"}
                </Label>
                <PasswordInput
                  id="account-erasure-current-password"
                  autoComplete="current-password"
                  value={password}
                  disabled={pending}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            )}
            <div className="space-y-2 px-4 text-sm">
              {pending && (
                <p role="status" className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Verificando
                  conta...
                </p>
              )}
              {error && (
                <p role="alert" className="text-destructive">
                  {error}
                </p>
              )}
              {assessment && <p role="status">{outcome[assessment]}</p>}
            </div>
            {!receipt && <SheetFooter className="mt-0">
              {methods.includes("password") && (
                <Button
                  type="button"
                  disabled={!password || pending || (available && confirmation !== "EXCLUIR")}
                  variant={available ? "destructive" : "default"}
                  onClick={() => void verify("password")}
                >
                  {available ? "Excluir com senha" : "Confirmar com senha"}
                </Button>
              )}
              {methods.includes("google") && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending || (available && confirmation !== "EXCLUIR")}
                  onClick={() => void verify("google")}
                >
                  {available ? "Excluir com Google" : "Confirmar com Google"}
                </Button>
              )}
            </SheetFooter>}
          </SheetContent>
        </Sheet>
        {available && <Link href="/conta/exclusao" className="ml-3 text-sm text-primary underline">Consultar recibo</Link>}
      </CardContent>
    </Card>
  );
}
