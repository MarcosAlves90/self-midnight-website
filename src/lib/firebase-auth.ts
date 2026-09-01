import { getAuth, type Auth } from "firebase/auth";
import { getFirebaseApp } from "./firebase-config";

let clientAuth: Auth | undefined;

export function getClientAuth(): Auth {
  if (typeof window === "undefined") {
    throw new Error("Firebase Auth só pode ser usado no cliente (browser).");
  }

  return (clientAuth ??= getAuth(getFirebaseApp()));
}
