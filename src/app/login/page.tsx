import type { Metadata } from "next";
import { Login } from "@/components/pages/login";
import { AuthPageWrapper } from "@/components/config/auth/auth-page-wrapper";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { AuthProviders } from "@/contexts/Providers";

const title = "Login";
const description = "Entre na sua conta para acessar suas fichas de RPG.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function LoginPage() {
  return (
    <AuthProviders>
      <AuthPageWrapper>
        <Login />
      </AuthPageWrapper>
    </AuthProviders>
  );
}
