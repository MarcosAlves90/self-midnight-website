import type { Metadata } from "next";
import { CampaignManagementPage } from "@/components/pages/campaign/campaign-management-page";

export const metadata: Metadata = {
  title: "Campanhas",
  description: "Organize sua mesa, gerencie membros e acompanhe os veículos da campanha.",
};

export default function CampaignsPage() {
  return <CampaignManagementPage />;
}
