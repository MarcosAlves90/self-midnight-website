import { describe, expect, it } from "vitest";
import { buildOgImageUrl, buildSocialMetadata } from "./og";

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

    expect(url).toBe(
      "/og?title=Login&subtitle=Acesse+sua+conta&badge=Alpha",
    );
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
    expect(metadata.openGraph?.images?.[0]?.url).toBe(expectedUrl);
    expect(metadata.twitter?.images?.[0]).toBe(expectedUrl);
  });
});
