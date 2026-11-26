"use client";

import { useRef, useState } from "react";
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
  const [pending, setPending] = useState(false);
  const [assessment, setAssessment] = useState<AccountErasurePreflightStatus>();
  const [error, setError] = useState("");
  const requestPending = useRef(false);
  const view = useRef(0);
  const methods = local ? [] : getAccountErasureMethods(user);

  function onOpenChange(next: boolean) {
    view.current += 1;
    setPassword("");
    setAssessment(undefined);
    setError("");
    setOpen(next);
  }

  async function verify(method: AccountErasureMethod) {
    if (!user || local || requestPending.current) return;
    requestPending.current = true;
    const requestView = view.current;
    const secret = method === "password" ? password : "";
    setPassword("");
    setPending(true);
    setError("");
    setAssessment(undefined);
    try {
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
          Esta tela apenas verifica sua identidade e os impedimentos já
          conhecidos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="mb-4 text-sm text-muted-foreground">
          {local
            ? "No modo local, não é possível verificar uma conta da nuvem."
            : methods.length === 0
              ? "A confirmação está disponível apenas para contas com senha ou Google."
              : "A exclusão ainda não é executada por esta tela. Nenhum pedido é enviado ao verificar a conta."}
        </p>
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetTrigger asChild>
            <Button variant="outline" disabled={methods.length === 0}>
              Verificar conta para exclusão
            </Button>
          </SheetTrigger>
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle>Verificar conta para exclusão</SheetTitle>
              <SheetDescription>
                Confirme sua identidade. Esta verificação não apaga dados e não
                agenda a exclusão.
              </SheetDescription>
            </SheetHeader>
            {methods.includes("password") && (
              <div className="space-y-2 px-4">
                <Label htmlFor="account-erasure-current-password">
                  Senha atual para verificar a conta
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
            <SheetFooter>
              {methods.includes("password") && (
                <Button
                  type="button"
                  disabled={!password || pending}
                  onClick={() => void verify("password")}
                >
                  Confirmar com senha
                </Button>
              )}
              {methods.includes("google") && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => void verify("google")}
                >
                  Confirmar com Google
                </Button>
              )}
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </CardContent>
    </Card>
  );
}
