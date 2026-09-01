import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getFirebaseApp } from "./firebase-config";

const app = getFirebaseApp();

// Auth só deve ser usado no cliente (browser)
const auth: Auth | null = typeof window !== "undefined" ? getAuth(app) : null;
const db: Firestore = getFirestore(app);

export { auth, db };
