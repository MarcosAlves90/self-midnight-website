import type { Metadata } from "next";
import { CampaignShopPage } from "@/components/pages/shop/campaign-shop-page";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Loja";
const description = "Encontre equipamentos e serviços para a sua campanha.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function LojaPage() {
  return <CampaignShopPage />;
}
