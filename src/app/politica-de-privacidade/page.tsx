import type { Metadata } from "next";
import Link from "next/link";
import ParallaxBackground from "@/components/ui/custom/parallax-background";
import GlitchText from "@/components/ui/custom/glitch-text";
import { buildSocialMetadata } from "@/lib/metadata/og";

type PolicySection = {
  id: string;
  title: string;
  description: string;
  bullets: string[];
};

type Highlight = {
  title: string;
  description: string;
};

const lastUpdated = "18/02/2026";

const highlights: Highlight[] = [
  {
    title: "Minimização e Finalidade",
    description:
      "Coletamos apenas o estritamente necessário para a operação do sistema, respeitando o princípio da necessidade da LGPD.",
  },
  {
    title: "Autonomia do Titular",
    description:
      "Você detém o controle total: acesse, retifique, porte ou exclua seus dados pessoais de forma simplificada.",
  },
  {
    title: "Defesa em Profundidade",
    description:
      "Segurança estruturada em múltiplas camadas, incluindo criptografia de ponta, firewalls e monitoramento ativo.",
  },
];

const sections: PolicySection[] = [
  {
    id: "visao-geral",
    title: "Visão Geral",
    description:
      "Esta Política de Privacidade estabelece o compromisso da MidNight Blue com a transparência e a segurança no tratamento de dados pessoais e operacionais durante o uso da plataforma.",
    bullets: [
      "Abrangência total sobre o ecossistema e serviços da plataforma.",
      "Conformidade com as melhores práticas de proteção de dados.",
      "Priorização da privacidade por padrão (Privacy by Design).",
    ],
  },
  {
    id: "dados-coletados",
    title: "Dados que Coletamos",
    description:
      "A coleta é limitada aos dados essenciais para garantir a funcionalidade, segurança e autenticidade da sua experiência.",
    bullets: [
      "Dados Cadastrais: Nome, e-mail e identificadores únicos de perfil.",
      "Dados Técnicos: Endereços IP (mascarados), logs de segurança e eventos de acesso.",
      "Conteúdo Gerado: Fichas, notas e ativos processados sob sua custódia.",
    ],
  },
  {
    id: "uso-dos-dados",
    title: "Finalidades do Tratamento",
    description:
      "O tratamento de dados é realizado para propósitos legítimos, específicos e informados ao usuário.",
    bullets: [
      "Gestão de identidade e manutenção de sessões seguras.",
      "Sincronização de progresso e persistência de dados em nuvem.",
      "Prevenção contra ameaças, acessos não autorizados e fraudes.",
      "Análise de performance para otimização contínua da infraestrutura.",
    ],
  },
  {
    id: "bases-legais",
    title: "Bases e Justificativas Legais",
    description:
      "Operamos fundamentados nas hipóteses previstas no Artigo 7º da LGPD.",
    bullets: [
      "Execução de Contrato: Para viabilizar a entrega dos serviços contratados.",
      "Legítimo Interesse: Para garantir a segurança cibernética e melhoria do produto.",
      "Consentimento: Para comunicações específicas ou recursos puramente opcionais.",
    ],
  },
  {
    id: "autenticacao",
    title: "Segurança de Credenciais",
    description:
      "Utilizamos protocolos de ponta para garantir que suas chaves de acesso permaneçam inacessíveis a terceiros.",
    bullets: [
      "Hash e Salting: Senhas nunca são armazenadas em texto simples.",
      "Gestão de Tokens: Tokens de sessão (JWT) com expiração controlada e revogação remota.",
      "Mecanismos de Recuperação: Processos seguros de validação de identidade via e-mail.",
    ],
  },
  {
    id: "seguranca",
    title: "Criptografia e Resiliência",
    description:
      "Adotamos medidas técnicas e administrativas para proteger seus dados contra acessos não autorizados e incidentes.",
    bullets: [
      "TLS/SSL: Criptografia de dados em trânsito entre seu navegador e nossos servidores.",
      "Isolamento de Dados: Bancos de dados segregados e controle de acesso rigoroso.",
      "Disponibilidade: Backups redundantes e planos de continuidade de serviço.",
    ],
  },
  {
    id: "compartilhamento",
    title: "Compartilhamento com Terceiros",
    description:
      "Não comercializamos dados pessoais. O compartilhamento ocorre apenas com parceiros essenciais à operação.",
    bullets: [
      "Cloud Infrastructure: Provedores de hospedagem escaláveis e seguros.",
      "Segurança e Diagnóstico: Ferramentas técnicas de telemetria de erro.",
      "Obrigação Legal: Atendimento a ordens judiciais ou requisições de autoridades competentes.",
    ],
  },
  {
    id: "direitos",
    title: "Direitos do Titular",
    description:
      "Garantimos o exercício pleno dos seus direitos conforme a legislação vigente.",
    bullets: [
      "Direito de Confirmação: Saber se realizamos tratamento de seus dados.",
      "Direito de Portabilidade: Solicitar a exportação de seus dados em formato estruturado.",
      "Direito ao Esquecimento: Solicitar a exclusão definitiva de sua conta e dados vinculados.",
    ],
  },
  {
    id: "contato",
    title: "Canal de Privacidade (DPO)",
    description:
      "Para qualquer questão relacionada à privacidade, nosso canal de suporte está à disposição.",
    bullets: [
      "Abertura de chamados internos via Central de Suporte.",
      "Prazo de resposta em conformidade com o período legal (15 dias para requisições complexas).",
    ],
  },
];

function SectionCard({ section }: { section: PolicySection }) {
  return (
    <section
      id={section.id}
      className="rounded-xl border border-white/10 bg-white/5 p-6 md:p-8 backdrop-blur-sm transition-all hover:border-blue-400/30"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-white text-xl md:text-2xl font-[family-name:var(--font-brevis)]">
            {section.title}
          </h2>
          <p className="text-white/70 text-sm md:text-base font-[family-name:var(--font-futura-pro-book)] mt-2 leading-relaxed">
            {section.description}
          </p>
        </div>
        <ul className="grid gap-2 text-sm md:text-base text-white/70 font-[family-name:var(--font-futura-pro-book)]">
          {section.bullets.map((item) => (
            <li key={item} className="flex gap-3">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]"></span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function HighlightCard({ title, description }: Highlight) {
  return (
    <div className="border border-white/10 bg-gradient-to-br from-blue-900/20 to-indigo-950/40 p-6 backdrop-blur-sm border-l-4 border-l-blue-500">
      <h3 className="text-white text-lg font-[family-name:var(--font-brevis)]">
        {title}
      </h3>
      <p className="text-white/70 text-sm font-[family-name:var(--font-futura-pro-book)] mt-2 leading-relaxed">
        {description}
      </p>
    </div>
  );
}

const title = "Política de Privacidade";
const description =
  "Saiba como a MidNight Blue aplica protocolos de segurança e privacidade de dados para proteger sua experiência.";

export const metadata: Metadata = {
  title,
  description,
  ...buildSocialMetadata({ title, description }),
};

export default function PrivacyPolicyPage() {
  return (
    <div className="relative min-h-screen bg-[#02040a] text-slate-200">
      <div className="relative overflow-hidden">
        <div className="relative min-h-[60vh] flex items-center">
          <ParallaxBackground
            src="gifprivacypolicy_ncr1rl.gif"
            alt="Midnight Blue Background"
            intensity={8}
            priority
          />
          <div className="relative z-10 w-full max-w-6xl mx-auto px-6 py-24">
            <div className="max-w-3xl space-y-6">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs md:text-sm text-white/70 hover:text-white hover:border-white/30 transition-all font-[family-name:var(--font-futura-pro-book)] group"
              >
                <span className="transition-transform group-hover:-translate-x-1">
                  ←
                </span>
                Voltar para a página inicial
              </Link>
              <p className="text-white/60 text-xs md:text-sm tracking-[0.3em] uppercase font-[family-name:var(--font-futura-pro-book)]">
                MidNight Blue Protocol
              </p>
              <h1 className="text-white text-4xl md:text-5xl lg:text-7xl font-[family-name:var(--font-brevis)] tracking-tight">
                <GlitchText
                  glitchChance={0.02}
                  glitchDuration={240}
                  intervalMs={200}
                  className="inline-block"
                >
                  Política de Privacidade
                </GlitchText>
              </h1>
              <p className="text-white/70 text-base md:text-lg font-[family-name:var(--font-futura-pro-book)] leading-relaxed max-w-2xl">
                Nossa arquitetura de segurança foi projetada para garantir que
                sua identidade e seus dados permaneçam sob seu controle total,
                utilizando padrões rigorosos de governança de dados.
              </p>
              <div className="flex flex-wrap gap-4 text-xs md:text-sm text-white/50 font-[family-name:var(--font-futura-pro-book)]">
                <span className="border border-white/10 rounded-xl px-3 py-1 bg-white/5">
                  Última atualização: {lastUpdated}
                </span>
                <span className="border border-white/10 rounded-xl px-3 py-1 bg-white/5">
                  Status: Operacional
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <main className="relative border-t border-white/10 bg-background/50">
        <div className="max-w-6xl mx-auto px-6 py-16 space-y-8">
          {/* Destaques de Segurança */}
          <div className="grid lg:grid-cols-3 gap-6">
            {highlights.map((item) => (
              <HighlightCard
                key={item.title}
                title={item.title}
                description={item.description}
              />
            ))}
          </div>

          {/* Sumário Navegável */}
          <nav className="border border-white/10 bg-white/5 p-6 md:p-8 backdrop-blur-sm">
            <h2 className="text-white text-xl font-[family-name:var(--font-brevis)] mb-6">
              Navegação Rápida
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm font-[family-name:var(--font-futura-pro-book)]">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="flex items-center gap-2 rounded-lg border border-white/5 px-4 py-3 text-white/60 hover:text-blue-400 hover:border-blue-400/30 hover:bg-blue-400/5 transition-all"
                >
                  <span className="text-[10px] opacity-50">
                    0{sections.indexOf(section) + 1}
                  </span>
                  {section.title}
                </a>
              ))}
            </div>
          </nav>

          {/* Seções de Conteúdo */}
          <div className="grid gap-6">
            {sections.map((section) => (
              <SectionCard key={section.id} section={section} />
            ))}
          </div>

          {/* Rodapé da Política */}
          <div className="border border-blue-500/20 bg-gradient-to-br from-slate-950 via-blue-950/20 to-black p-8 text-center">
            <h2 className="text-white text-xl md:text-2xl font-[family-name:var(--font-brevis)]">
              Compromisso com a Atualização
            </h2>
            <p className="text-white/70 text-sm md:text-base font-[family-name:var(--font-futura-pro-book)] mt-4 leading-relaxed max-w-2xl mx-auto">
              Reservamos o direito de atualizar este protocolo para refletir
              mudanças regulatórias ou novas camadas de segurança implementadas.
              Notificações serão enviadas para alterações que impactem o
              tratamento de dados sensíveis.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
