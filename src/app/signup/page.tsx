import type { Metadata } from "next";
import { Signup } from "@/components/pages/signup";
import { AuthPageWrapper } from "@/components/config/auth/auth-page-wrapper";
import { buildSocialMetadata } from "@/lib/metadata/og";
import { AuthProviders } from "@/contexts/Providers";

const title = "Cadastro";
const description = "Crie sua conta para começar sua jornada em MidNight.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function SignupPage() {
  return (
    <AuthProviders>
      <AuthPageWrapper>
        <Signup />
      </AuthPageWrapper>
    </AuthProviders>
  );
}
