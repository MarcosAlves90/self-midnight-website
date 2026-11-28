const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function isAccountErasureJobId(value: unknown): value is string {
  return typeof value === "string" && jobIdPattern.test(value);
}


export const accountErasureReceiptStorageKey = "midnight-account-erasure-receipt";
