import {
  Activity,
  AlertTriangle,
  BookOpen,
  FileText,
  Shield,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeading } from "@/components/ui/page-heading";

export function IdentityHeading() {
  return (
    <PageHeading
      id="identity-heading"
      title="Identidade"
      description="Edite o retrato, os dados e a história do personagem."
    />
  );
}

const sections = {
  personal: {
    title: "Dados pessoais",
    Icon: FileText,
    fields: [
      "Codinome",
      "Nome civil",
      "Local de Nascimento",
      "Ocupação",
      "Cor favorita",
    ],
    grid: "grid gap-4 @min-[23rem]:grid-cols-2 @min-[23rem]:gap-x-5",
  },
  biometrics: {
    title: "Características físicas",
    Icon: Activity,
    fields: ["Gênero", "Idade", "Altura", "Peso", "Olhos", "Cabelo"],
    grid: "grid min-w-0 grid-cols-2 gap-3",
  },
  origin: {
    title: "Grupos e origem",
    Icon: Shield,
    fields: [
      "Afiliação",
      "Base de Operações",
      "Origem dos Poderes",
      "Motivação",
    ],
    grid: "grid min-w-0 gap-4 @min-[20rem]:grid-cols-2",
  },
  history: { title: "História", Icon: BookOpen },
  complications: { title: "Complicações", Icon: AlertTriangle },
} as const;

export function IdentitySectionLoading({
  section,
}: {
  section: keyof typeof sections;
}) {
  const { title, Icon } = sections[section];
  const details = sections[section];
  return (
    <section
      aria-label={title}
      aria-busy="true"
      className="@container min-w-0 rounded-xl border bg-card p-4 sm:p-5"
    >
      <div className="mb-4 flex items-center gap-2 border-b border-border/40 pb-3">
        <Icon className="size-4 text-primary" aria-hidden="true" />
        <h2 className="text-base font-semibold">{title}</h2>
      </div>
      {"fields" in details ? (
        <div className={details.grid}>
          {details.fields.map((label) => (
            <div key={label} className="min-w-0 space-y-2">
              <p className="text-xs font-medium">{label}</p>
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <Skeleton className="h-[200px] w-full" />
      )}
    </section>
  );
}
