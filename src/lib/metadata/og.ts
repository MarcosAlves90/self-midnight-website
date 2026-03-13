import type { Metadata } from "next";

const SITE_NAME = "MidNight";

type SocialMetadataInput = {
  title: string;
  description: string;
  badge?: string;
};

export function buildOgImageUrl({
  title,
  description,
  badge,
}: SocialMetadataInput) {
  const params = new URLSearchParams();

  if (title) params.set("title", title);
  if (description) params.set("subtitle", description);
  if (badge) params.set("badge", badge);

  const query = params.toString();
  return query ? `/og?${query}` : "/og";
}

export function buildSocialMetadata({
  title,
  description,
  badge,
}: SocialMetadataInput): Pick<Metadata, "openGraph" | "twitter"> {
  const imageUrl = buildOgImageUrl({ title, description, badge });

  return {
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      images: [{ url: imageUrl }],
    },
    twitter: {
      card: "summary_large_image",
      images: [imageUrl],
    },
  };
}
