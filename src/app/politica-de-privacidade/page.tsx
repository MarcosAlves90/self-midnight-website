import ParallaxBackground from "@/components/ui/custom/parallax-background";
import GlitchText from "@/components/ui/custom/glitch-text";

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
    title: "Transparencia",
    description:
      "Explicamos o que coletamos, por que coletamos e como voce pode gerenciar seus dados.",
  },
  {
    title: "Controle do Usuario",
    description:
      "Voce pode acessar, corrigir, exportar ou excluir seus dados quando quiser.",
  },
  {
    title: "Seguranca por Padrao",
    description:
      "Camadas de protecao, registro de acesso e boas praticas para reduzir riscos.",
  },
];

const sections: PolicySection[] = [
  {
    id: "visao-geral",
    title: "Visao Geral",
    description:
      "Esta Politica de Privacidade descreve como a MidNight Blue trata seus dados quando voce usa a plataforma, incluindo cadastro, uso de fichas, conteudos e recursos internos.",
    bullets: [
      "A politica se aplica a todas as experiencias dentro do sistema.",
      "Ao usar a plataforma, voce concorda com estes termos.",
      "Em caso de duvida, priorizamos a protecao do usuario.",
    ],
  },
  {
    id: "dados-coletados",
    title: "Dados que Coletamos",
    description:
      "Coletamos apenas o necessario para oferecer a experiencia e manter a seguranca da conta.",
    bullets: [
      "Dados de conta: nome, e-mail, credenciais e preferencia de perfil.",
      "Dados de uso: registros de acesso, acoes no sistema e eventos de seguranca.",
      "Conteudo gerado: fichas, notas, configuracoes e arquivos enviados.",
    ],
  },
  {
    id: "uso-dos-dados",
    title: "Como Usamos os Dados",
    description:
      "Seus dados sao utilizados para operacao, suporte e evolucao da plataforma.",
    bullets: [
      "Criar e gerenciar sua conta e sessao autenticada.",
      "Sincronizar progresso e permitir acesso multiplataforma.",
      "Prevenir abusos, fraudes e incidentes de seguranca.",
      "Melhorar recursos, performance e estabilidade.",
    ],
  },
  {
    id: "bases-legais",
    title: "Bases Legais",
    description:
      "Tratamos dados com base em consentimento, execucao de contrato e interesse legitimo.",
    bullets: [
      "Consentimento quando exigido para funcionalidades especificas.",
      "Execucao do contrato ao fornecer recursos e suporte.",
      "Interesse legitimo para seguranca e melhoria do produto.",
    ],
  },
  {
    id: "compartilhamento",
    title: "Compartilhamento",
    description:
      "Nao vendemos dados. Compartilhamos somente com provedores essenciais.",
    bullets: [
      "Provedores de infraestrutura e armazenamento em nuvem.",
      "Ferramentas de analise de uso e diagnostico de falhas.",
      "Autoridades legais quando exigido por lei.",
    ],
  },
  {
    id: "seguranca",
    title: "Armazenamento e Seguranca",
    description:
      "Aplicamos medidas tecnicas e organizacionais para proteger informacoes.",
    bullets: [
      "Controle de acesso e monitoramento de atividades.",
      "Criptografia em transito e, quando aplicavel, em repouso.",
      "Backups e rotinas para integridade e disponibilidade.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies e Tecnologias",
    description:
      "Utilizamos cookies e tecnologias similares para manter a sessao e melhorar a experiencia.",
    bullets: [
      "Cookies essenciais para autenticacao e seguranca.",
      "Preferencias de interface e idioma.",
      "Metricas agregadas para entender uso do sistema.",
    ],
  },
  {
    id: "direitos",
    title: "Seus Direitos",
    description:
      "Voce pode solicitar acesso, correcao, portabilidade ou exclusao dos dados.",
    bullets: [
      "Acesso e exportacao de dados pessoais.",
      "Correcao de informacoes incompletas ou desatualizadas.",
      "Exclusao da conta com eliminacao de dados, quando aplicavel.",
    ],
  },
  {
    id: "retencao",
    title: "Retencao",
    description:
      "Mantemos dados apenas pelo tempo necessario para cumprir finalidades e obrigacoes legais.",
    bullets: [
      "Dados de conta permanecem enquanto a conta estiver ativa.",
      "Registros de seguranca podem ser mantidos por periodos adicionais.",
      "Backups possuem janelas de retencao limitadas.",
    ],
  },
  {
    id: "transferencias",
    title: "Transferencias Internacionais",
    description:
      "Se houver uso de infraestrutura global, adotamos garantias adequadas.",
    bullets: [
      "Padroes contratuais e medidas de seguranca adicionais.",
      "Restricoes de acesso para proteger dados sensiveis.",
    ],
  },
  {
    id: "contato",
    title: "Contato",
    description:
      "Para duvidas ou solicitacoes de privacidade, utilize o canal de suporte dentro do sistema.",
    bullets: [
      "Abra um ticket informando o tipo de solicitacao.",
      "Respostas seguem o prazo legal aplicavel.",
    ],
  },
];

function SectionCard({ section }: { section: PolicySection }) {
  return (
    <section
      id={section.id}
      className="rounded-xl border border-white/10 bg-white/5 p-6 md:p-8 backdrop-blur-sm"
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
        <ul className="space-y-2 text-sm md:text-base text-white/70 font-[family-name:var(--font-futura-pro-book)]">
          {section.bullets.map((item) => (
            <li key={item} className="flex gap-3">
              <span className="mt-1 h-2 w-2 rounded-full bg-blue-400/80"></span>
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
    <div className="rounded-xl border border-white/10 bg-gradient-to-br from-blue-900/30 to-indigo-900/30 p-6 backdrop-blur-sm">
      <h3 className="text-white text-lg font-[family-name:var(--font-brevis)]">
        {title}
      </h3>
      <p className="text-white/70 text-sm font-[family-name:var(--font-futura-pro-book)] mt-2 leading-relaxed">
        {description}
      </p>
    </div>
  );
}

export const metadata = {
  title: "Politica de Privacidade",
  description:
    "Entenda como a MidNight Blue coleta, usa e protege seus dados pessoais.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="relative overflow-hidden">
        <div className="relative min-h-[70vh] flex items-center">
          <ParallaxBackground
            src="landing-page_vgw7yx.gif"
            alt="Midnight Blue Background"
            intensity={6}
          />
          <div className="relative z-10 w-full max-w-6xl mx-auto px-6 py-24">
            <div className="max-w-3xl space-y-6">
              <p className="text-white/60 text-xs md:text-sm tracking-[0.3em] uppercase font-[family-name:var(--font-futura-pro-book)]">
                MidNight Blue Protocol
              </p>
              <h1 className="text-white text-4xl md:text-5xl lg:text-6xl font-[family-name:var(--font-brevis)]">
                <GlitchText
                  glitchChance={0.02}
                  glitchDuration={240}
                  intervalMs={200}
                  className="inline-block"
                >
                  Politica de Privacidade
                </GlitchText>
              </h1>
              <p className="text-white/70 text-base md:text-lg font-[family-name:var(--font-futura-pro-book)] leading-relaxed">
                Transparencia e confianca fazem parte da experiencia do sistema.
                Esta pagina explica como tratamos dados, com linguagem clara e
                controles para voce decidir.
              </p>
              <div className="flex flex-wrap gap-4 text-sm text-white/60 font-[family-name:var(--font-futura-pro-book)]">
                <span className="border border-white/10 rounded-full px-4 py-1 bg-white/5">
                  Ultima atualizacao: {lastUpdated}
                </span>
                <span className="border border-white/10 rounded-full px-4 py-1 bg-white/5">
                  Versao: MidNight Blue
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-background">
        <div className="max-w-6xl mx-auto px-6 py-16 space-y-12">
          <div className="grid lg:grid-cols-3 gap-6">
            {highlights.map((item) => (
              <HighlightCard
                key={item.title}
                title={item.title}
                description={item.description}
              />
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-6 md:p-8 backdrop-blur-sm">
            <h2 className="text-white text-xl md:text-2xl font-[family-name:var(--font-brevis)]">
              Sumario
            </h2>
            <div className="mt-4 grid md:grid-cols-2 gap-3 text-sm md:text-base font-[family-name:var(--font-futura-pro-book)]">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="rounded-lg border border-white/10 px-4 py-3 text-white/70 hover:text-white hover:border-white/30 transition-colors"
                >
                  {section.title}
                </a>
              ))}
            </div>
          </div>

          <div className="grid gap-6">
            {sections.map((section) => (
              <SectionCard key={section.id} section={section} />
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-gradient-to-br from-slate-900/60 via-blue-900/40 to-indigo-900/40 p-6 md:p-8 backdrop-blur-sm">
            <h2 className="text-white text-xl md:text-2xl font-[family-name:var(--font-brevis)]">
              Alteracoes nesta Politica
            </h2>
            <p className="text-white/70 text-sm md:text-base font-[family-name:var(--font-futura-pro-book)] mt-3 leading-relaxed">
              Podemos atualizar esta politica para refletir melhorias no sistema
              ou mudancas legais. Caso isso aconteca, a data de atualizacao sera
              revisada e, quando necessario, comunicaremos dentro da plataforma.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
