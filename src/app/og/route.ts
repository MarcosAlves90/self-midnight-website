import {
  buildOgImage,
  getOgTextFromSearchParams,
} from "./og-image";

export const runtime = "edge";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const text = getOgTextFromSearchParams(searchParams);
  return buildOgImage(text);
}
