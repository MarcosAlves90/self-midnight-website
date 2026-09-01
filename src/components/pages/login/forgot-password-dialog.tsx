"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormInput } from "@/components/ui/form-input";
import { Field, FieldLabel, FieldGroup } from "@/components/ui/field";
import { authSuccess, authError } from "@/lib/toast";
import { getFirebaseErrorMessage } from "@/lib/firebase-errors";
import { sendPasswordResetEmail } from "firebase/auth";
import { getClientAuth } from "@/lib/firebase-auth";

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ForgotPasswordDialog({
  open,
  onOpenChange,
}: ForgotPasswordDialogProps) {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!email) return;

    setLoading(true);
    try {
      const auth = getClientAuth();
      await sendPasswordResetEmail(auth, email);
      authSuccess(
        "E-mail de redefinição enviado! Verifique sua caixa de entrada.",
      );
      onOpenChange(false);
      setEmail("");
    } catch (err: unknown) {
      console.error(err);
      authError(getFirebaseErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Recuperar Senha</DialogTitle>
          <DialogDescription>
            Insira seu e-mail abaixo para receber um link de redefinição de
            senha.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleResetPassword}>
          <FieldGroup className="py-4">
            <Field>
              <FieldLabel htmlFor="reset-email">E-mail</FieldLabel>
              <FormInput
                id="reset-email"
                type="email"
                placeholder="seu-email@exemplo.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={loading}>
              {loading ? "Enviando..." : "Enviar Link"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
