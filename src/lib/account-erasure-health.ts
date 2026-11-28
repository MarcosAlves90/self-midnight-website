import type { Firestore } from "firebase-admin/firestore";

export const ACCOUNT_ERASURE_HEALTH_COLLECTION = "privateAccountErasureHealth";
const maximumHeartbeatAge = 15 * 60 * 1000;

export function accountErasureHealthRef(db: Pick<Firestore, "collection">) {
  return db.collection(ACCOUNT_ERASURE_HEALTH_COLLECTION).doc("worker");
}

export async function isAccountErasureWorkerHealthy(
  db: Pick<Firestore, "collection">,
  now = Date.now(),
) {
  const record = (await accountErasureHealthRef(db).get()).data();
  const time = record?.checkedAt;
  if (time == null || typeof time.toMillis !== "function") return false;
  const age = now - time.toMillis();
  return Number.isFinite(age) && age >= 0 && age <= maximumHeartbeatAge;
}
