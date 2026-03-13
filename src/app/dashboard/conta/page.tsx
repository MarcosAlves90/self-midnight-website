import type { Metadata } from "next";
import { Settings } from "@/components/pages/account";
import { buildSocialMetadata } from "@/lib/metadata/og";

const title = "Configurações da Conta";
const description = "Gerencie suas informações de perfil e segurança.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function AccountPage() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <Settings />
    </div>
  );
}
