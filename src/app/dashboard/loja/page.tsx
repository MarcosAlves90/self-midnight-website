import type { Metadata } from "next";
import { CampaignShopCatalog } from "@/components/pages/shop/campaign-shop-catalog";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { CampaignShopPurchases } from "@/components/pages/shop/campaign-shop-purchases";

const title = "Loja";
const description =
  "Explore diferentes estabelecimentos para equipamentos e serviços.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function LojaPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Loja</h1>
        <p className="text-muted-foreground">
          Explore diferentes estabelecimentos para equipamentos e serviços.
        </p>
        <div className="mt-4"><CampaignShopPurchases /></div>
      </div>
      <CampaignShopCatalog />
    </div>
  );
}
