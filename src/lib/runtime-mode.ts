export type RuntimeMode = "local" | "firebase";

type RuntimeEnvironment = Readonly<Record<string, string | undefined>>;

const REQUIRED_FIREBASE_ENV_VARS = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
] as const;

export function hasFirebaseConfig(
  environment: RuntimeEnvironment = process.env,
): boolean {
  return REQUIRED_FIREBASE_ENV_VARS.every((name) =>
    Boolean(environment[name]?.trim()),
  );
}

export function getRuntimeMode(
  environment: RuntimeEnvironment = process.env,
): RuntimeMode {
  if (environment.NODE_ENV === "production") return "firebase";
  if (environment.NEXT_PUBLIC_LOCAL_MODE === "true") return "local";
  if (environment.NEXT_PUBLIC_LOCAL_MODE === "false") return "firebase";

  return hasFirebaseConfig(environment) ? "firebase" : "local";
}

// Referências estáticas são necessárias para o Next.js substituir as variáveis
// públicas no bundle do navegador.
const runtimeEnvironment: RuntimeEnvironment = {
  NODE_ENV: process.env.NODE_ENV,
  NEXT_PUBLIC_LOCAL_MODE: process.env.NEXT_PUBLIC_LOCAL_MODE,
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const runtimeMode = getRuntimeMode(runtimeEnvironment);
export const isLocalMode = runtimeMode === "local";
export const isFirebaseConfigured = hasFirebaseConfig(runtimeEnvironment);
