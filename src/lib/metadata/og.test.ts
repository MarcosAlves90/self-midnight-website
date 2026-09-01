import { describe, expect, it } from "vitest";
import { buildOgImageUrl, buildSocialMetadata } from "./og";

function firstImageUrl(images: unknown): string | undefined {
  if (Array.isArray(images)) return firstImageUrl(images[0]);
  if (typeof images === "string") return images;
  if (
    images &&
    typeof images === "object" &&
    "url" in images &&
    typeof images.url === "string"
  ) {
    return images.url;
  }
  return undefined;
}

describe("buildOgImageUrl", () => {
  it("builds a query string with title and subtitle", () => {
    const url = buildOgImageUrl({
      title: "Cadastro",
      description: "Crie sua conta",
    });

    expect(url).toBe("/og?title=Cadastro&subtitle=Crie+sua+conta");
  });

  it("includes badge when provided", () => {
    const url = buildOgImageUrl({
      title: "Login",
      description: "Acesse sua conta",
      badge: "Alpha",
    });

    expect(url).toBe("/og?title=Login&subtitle=Acesse+sua+conta&badge=Alpha");
  });
});

describe("buildSocialMetadata", () => {
  it("maps openGraph and twitter metadata consistently", () => {
    const metadata = buildSocialMetadata({
      title: "Dashboard",
      description: "Painel de controle do MidNight Blue.",
    });

    const expectedUrl =
      "/og?title=Dashboard&subtitle=Painel+de+controle+do+MidNight+Blue.";

    expect(metadata.openGraph?.title).toBe("Dashboard");
    expect(metadata.openGraph?.description).toBe(
      "Painel de controle do MidNight Blue.",
    );
    const openGraphImages = metadata.openGraph?.images;
    const twitterImages = metadata.twitter?.images;

    expect(firstImageUrl(openGraphImages)).toBe(expectedUrl);
    expect(firstImageUrl(twitterImages)).toBe(expectedUrl);
  });
});
