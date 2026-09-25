import { AuthProviders } from "@/contexts/Providers";

export default function CampaignsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <AuthProviders>{children}</AuthProviders>;
}
