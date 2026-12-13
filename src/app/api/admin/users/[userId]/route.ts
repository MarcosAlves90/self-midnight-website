import { tabletopPersonalPreference } from "@/lib/tabletop-personal-preference-storage";
import { diceViewerPreference } from "@/lib/tabletop-dice-storage";
import { privateTableAccountRole } from "@/lib/private-table-account-lifecycle";
import { withAccountAdministrativeFence } from "@/lib/account-erasure-write-guard";
import { demoteTabletopAdministrator } from "@/lib/tabletop-membership";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";

/**
 * Helper para validar se o requisitante é ADMIN
 */
async function checkAdmin(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return false;

  const token = authHeader.split(" ")[1];
  try {
    const decoded = await verifyIdToken(token);
    return decoded.admin === true;
  } catch {
    return false;
  }
}

/**
 * PATCH - Altera status da conta (Admin, Congelar)
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const { userId } = await params;

  if (!(await checkAdmin(req))) {
    return NextResponse.json({ message: "Não autorizado" }, { status: 403 });
  }

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    const { isAdmin, disabled } = await req.json();
    const updates: Record<string, boolean> = {};

    const updated = await withAccountAdministrativeFence(adminDb, userId, async () => {
      const changingRole = typeof isAdmin === "boolean" || typeof disabled === "boolean";
      const tableRole = privateTableAccountRole(adminDb, userId);
      // Leave the mirror blocked if an authoritative privilege change fails.
      if (changingRole) {
        const existing = (await tableRole.get()).data();
        if (existing?.deletionPending === true || existing?.deleted === true)
          return false;
        await tableRole.set({ blocked: true }, { merge: true });
      }

      // 1. Atualizar Custom Claims e Firestore para Admin
      if (typeof isAdmin === "boolean") {
        const userRecord = await adminAuth.getUser(userId);
        const existingClaims = userRecord.customClaims || {};
        const setRole = () => adminAuth.setCustomUserClaims(userId, { ...existingClaims, admin: isAdmin });
        if (!isAdmin && existingClaims.admin === true) {
          await demoteTabletopAdministrator(adminDb, userId, setRole, async () =>
            (await adminAuth.getUser(userId)).customClaims?.admin === true);
        } else {
          await setRole();
        }
        updates.isAdmin = isAdmin;
      }

      // 2. Atualizar Status de Desabilitado (Congelar)
      if (typeof disabled === "boolean") {
        await adminAuth.updateUser(userId, { disabled });
        updates.disabled = disabled;
      }

      if (changingRole) {
        const currentRole = await adminAuth.getUser(userId);
        const admin = currentRole.customClaims?.admin === true;
        const accountDisabled = currentRole.disabled === true;
        if ((typeof isAdmin === "boolean" && admin !== isAdmin) ||
            (typeof disabled === "boolean" && accountDisabled !== disabled)) {
          throw new Error("O provedor ainda não confirmou a alteração da conta.");
        }
        await adminDb.collection("users").doc(userId).set(updates, { merge: true });
        await tableRole.set({ admin, disabled: accountDisabled, blocked: false });
      }
      return true;
    });

    if (!updated) {
      return NextResponse.json({ message: "A conta está excluída ou com exclusão pendente." }, { status: 409 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[AdminAPI] Error updating user:", error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Erro desconhecido" },
      { status: 500 },
    );
  }
}

/**
 * DELETE - Exclui a conta permanentemente
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  const { userId } = await params;

  if (!(await checkAdmin(req))) {
    return NextResponse.json({ message: "Não autorizado" }, { status: 403 });
  }

  try {
    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();
    await withAccountAdministrativeFence(adminDb, userId, async () => {
      const tableRole = privateTableAccountRole(adminDb, userId);
      // Keep a durable denial through provider uncertainty and expired fences.
      await tableRole.set({ blocked: true, deletionPending: true }, { merge: true });
      await adminAuth.deleteUser(userId).catch((error: unknown) => {
        if (!error || typeof error !== "object" || !("code" in error) || error.code !== "auth/user-not-found") throw error;
      });
      await tableRole.set({ admin: false, disabled: true, blocked: true, deletionPending: false, deleted: true });

      // 2. Excluir dados do Firestore (recursivo)
      await diceViewerPreference(adminDb, userId).delete();
      await tabletopPersonalPreference(adminDb, userId).delete();
      const userRef = adminDb.collection("users").doc(userId);
      if (typeof adminDb.recursiveDelete === "function") {
        await adminDb.recursiveDelete(userRef);
      } else {
        await userRef.delete();
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[AdminAPI] Error deleting user:", error);
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Erro desconhecido" },
      { status: 500 },
    );
  }
}
