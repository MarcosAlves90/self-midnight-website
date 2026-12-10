import { QuicknessOptions } from "./quickness-options";
import { SummonScopeOptions, VariableScopeOptions } from "./scene-control-scope-options";
import { LuckControlOptions } from "./luck-control-options";
import { ImmunityOptions } from "./immunity-options";
import { CamuflagemScopeOptions, RemoteScopeOptions, CommunicationScopeOptions, IllusionScopeOptions } from "./sensory-scope-options";
import { FC } from "react";
import { EffectOptions } from "../types";
import { AmbienteOptions } from "./ambiente-options";
import { CompreenderOptions } from "./compreender-options";
import { CaracteristicaOptions } from "./caracteristica-options";
import { MovimentoOptions } from "./movimento-options";
import { SentidosOptions } from "./sentidos-options";
import { AflicaoOptions } from "./aflicao-options";
import { MorphOptions } from "./morph-options";
import { EnfraquecerOptions } from "./enfraquecer-options";

interface EffectOptionConfig {
  component: FC<{
    options: EffectOptions;
    rank: number;
    onChange: (opts: EffectOptions) => void;
    extraConditionCount?: number;
    maxAfflictionDegree?: number;
  }>;
  title: string;
  description: string;
  infoTip: string;
}

export const EFFECT_OPTIONS_REGISTRY: Record<string, EffectOptionConfig> = {
  rapidez: {
    component: QuicknessOptions,
    title: "Escopo de Rapidez",
    description: "Registre quais tarefas de rotina podem ser aceleradas.",
    infoTip: "Não acelera testes não rotineiros nem o deslocamento.",
  },
  invocar: {
    component: SummonScopeOptions, title: "Modelo de capanga",
    description: "Defina a ficha do capanga.", infoTip: "O mestre precisa aprovar o modelo vinculado à campanha.",
  },
  variavel: {
    component: VariableScopeOptions, title: "Escopo de Variável",
    description: "Selecione o tipo de adaptação.", infoTip: "O repertório precisa respeitar o descritor e o Nível de Poder.",
  },
  camuflagem: {
    component: CamuflagemScopeOptions, title: "Camuflagem",
    description: "Escolha o sentido ocultado.", infoTip: "O efeito não oculta automaticamente de outros sentidos.",
  },
  "sentido-remoto": {
    component: RemoteScopeOptions, title: "Sentido Remoto",
    description: "Escolha o sentido deslocado.", infoTip: "O ponto de observação é escolhido no encontro.",
  },
  comunicacao: {
    component: CommunicationScopeOptions, title: "Comunicação",
    description: "Escolha o meio de transmissão.", infoTip: "O alcance depende da graduação comprada.",
  },
  ilusao: {
    component: IllusionScopeOptions, title: "Ilusão",
    description: "Escolha o tipo de sentido afetado.", infoTip: "O efeito não cria barreiras, luz ou dano reais.",
  },
  aflicao: {
    component: AflicaoOptions,
    title: "Configuração de Aflição",
    description:
      "Defina o teste de resistência e as condições aplicadas por grau de falha.",
    infoTip:
      "A Aflição exige teste de Fortitude ou Vontade contra CD (Graduação + 10). Configure os efeitos para falha por 1, 2 e 3 graus.",
  },
  enfraquecer: {
    component: EnfraquecerOptions,
    title: "Configuração de Enfraquecer",
    description:
      "Escolha a resistência e a característica que perderá pontos temporariamente.",
    infoTip:
      "Enfraquecer exige Fortitude ou Vontade contra CD (Graduação + 10). A falha reduz a característica pela margem, até o limite da graduação.",
  },
  "controle-sorte": {
    component: LuckControlOptions, title: "Controle de Sorte", description: "Registre a capacidade comprada.",
    infoTip: "Conceder move um ponto heróico do doador para outro personagem. Não cria pontos.",
  },
  imunidade: {
    component: ImmunityOptions, title: "Cobertura de Imunidade",
    description: "Selecione a proteção comprada para esta graduação.",
    infoTip: "O encontro não deduz a cobertura pelo nome do poder.",
  },
  morfar: {
    component: MorphOptions,
    title: "Aparência de Morfar",
    description: "Registre a forma cosmética fixa de Morfar 1.",
    infoTip: "Morfar altera a aparência, não os traços. O bônus de disfarce só vale para a forma assumida.",
  },
  movimento: {
    component: MovimentoOptions,
    title: "Opções de Movimento",
    description:
      "Cada graduação permite escolher uma opção ou aumentar seu nível.",
    infoTip:
      "Algumas opções possuem múltiplos níveis (como Viagem Temporal). Cada nível consome uma graduação do efeito Movimento.",
  },
  ambiente: {
    component: AmbienteOptions,
    title: "Opções de Ambiente",
    description:
      "Distribua as graduações entre os diferentes tipos de alteração ambiental.",
    infoTip:
      "Cada graduação permite ativar um novo tipo de efeito ambiental ou aumentar a intensidade de um já existente.",
  },
  compreender: {
    component: CompreenderOptions,
    title: "Opções de Compreender",
    description: "Distribua as graduações entre as categorias de compreensão.",
    infoTip:
      "Cada graduação permite entender ou falar com diferentes tipos de seres/objetos.",
  },
  "caracteristica-aumentada": {
    component: CaracteristicaOptions,
    title: "Característica Aumentada",
    description: "Escolha as características que este poder aprimora.",
    infoTip:
      "Transforma uma característica natural em um efeito de poder, permitindo modificadores e façanhas.",
  },
  sentidos: {
    component: SentidosOptions,
    title: "Configuração Sensorial",
    description: "Distribua os pontos de graduação entre as opções sensoriais.",
    infoTip:
      "Cada graduação no efeito Sentidos concede 1 ponto para comprar as opções desta lista. Algumas opções custam mais de 1 ponto (ex: Visão no Escuro custa 2).",
  },
};
