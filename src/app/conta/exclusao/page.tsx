"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { accountErasureReceiptStorageKey, isAccountErasureJobId } from "@/lib/account-erasure-receipt";

export default function AccountErasureStatusPage() {
  const [receipt, setReceipt] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(accountErasureReceiptStorageKey);
        if (saved) setReceipt((value) => value || saved);
      }
      catch { /* A previously saved receipt is optional. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = receipt.trim();
    if (busy || !isAccountErasureJobId(id)) return;
    setFeedback("");
    setBusy(true);
    try {
      const response = await fetch("/api/account/erasure/status", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt: id }),
      });
      const data = await response.json() as { status?: unknown };
      setFeedback(data.status === "complete"
        ? "Exclusão concluída. A conta e os dados privados cobertos pelo pedido foram removidos; o histórico compartilhado elegível foi anonimizado."
        : data.status === "processing"
          ? "O pedido ainda está em processamento."
          : data.status === "unknown"
            ? "Recibo inexistente ou expirado."
            : "Não foi possível consultar o recibo agora.");
    } catch {
      setFeedback("Não foi possível consultar o recibo agora.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-lg space-y-6 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Consultar exclusão de conta</h1>
        <p className="text-sm text-muted-foreground">Use o recibo do seu pedido. Você não precisa entrar na conta.</p>
      </div>
      <form className="space-y-3 rounded-xl border bg-card p-4 sm:p-5" onSubmit={check}>
        <Label htmlFor="account-erasure-receipt">Recibo</Label>
        <Input id="account-erasure-receipt" autoComplete="off"
          value={receipt} disabled={busy} onChange={(event) => {
            setReceipt(event.target.value);
            setFeedback("");
          }} />
        <Button type="submit" disabled={busy || !isAccountErasureJobId(receipt.trim())}>
          {busy ? "Consultando..." : "Consultar pedido"}
        </Button>
        {feedback && <p className="text-sm" role="status">{feedback}</p>}
      </form>
      <Link href="/login" className="text-sm text-primary underline">Voltar para entrar</Link>
    </main>
  );
}
