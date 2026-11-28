import { getClientAuth } from "@/lib/firebase-auth";

export async function requestAccountMedia(
  method: "POST" | "DELETE",
  body: Record<string, unknown>,
): Promise<Response> {
  const user = getClientAuth().currentUser;
  if (!user) throw new Error("Entre na sua conta para alterar imagens.");
  const token = await user.getIdToken();
  if (getClientAuth().currentUser?.uid !== user.uid)
    throw new Error("A conta ativa mudou. Tente novamente.");
  return fetch("/api/upload", {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
}
