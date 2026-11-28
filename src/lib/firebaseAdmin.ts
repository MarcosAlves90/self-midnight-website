import admin from "firebase-admin";
import {
  assertAccountNotUnderErasure,
  isAccountErasureEnabled,
} from "./account-erasure-write-guard";

// Variáveis esperadas: FIREBASE_PRIVATE_KEY, FIREBASE_CLIENT_EMAIL, FIREBASE_PROJECT_ID

function getAdminApp() {
  if (admin.apps.length) return admin.app();

  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (
    !process.env.FIREBASE_CLIENT_EMAIL ||
    !process.env.FIREBASE_PROJECT_ID ||
    !privateKey
  ) {
    throw new Error(
      "Firebase Admin não inicializado: faltam variáveis de ambiente",
    );
  }

  return admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey,
    }),
  });
}

export function getAdminAuth() {
  return getAdminApp().auth();
}

export function getAdminDb() {
  return getAdminApp().firestore();
}

export async function verifyIdToken(idToken: string) {
  const auth = getAdminAuth();
  if (!isAccountErasureEnabled()) return auth.verifyIdToken(idToken);
  const identity = await auth.verifyIdToken(idToken, true);
  await assertAccountNotUnderErasure(getAdminDb(), identity.uid);
  return identity;
}
