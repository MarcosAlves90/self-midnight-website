# Ficha Legalizável — Especificação De Design

**Status:** proposta para revisão

**Data:** 2026-09-02

**Objetivo:** transformar a ficha atual em uma construção auditável, adicionando vantagens e um cálculo central de pontos de poder sem quebrar fichas ou pacotes existentes.

## Contexto e evidências

O livro-base de Mutantes & Malfeitores 3ª edição trata o personagem como um conjunto de características compradas por pontos de poder. Nas páginas 23–26, a criação relaciona nível de poder, orçamento, habilidades, defesas, perícias, vantagens e poderes; a página 24 explicita que vantagens custam um ponto por vantagem ou graduação. Nas páginas 77–88, vantagens aparecem como categoria própria, com quatro tipos e benefícios específicos.

No site, `CharacterDocument` possui identidade, atributos, perícias, poderes, status e defesas, mas não possui `advantages`. `AdvancedStatus` soma somente atributos, defesas, perícias e poderes, enquanto os limites de perícia, defesa e poder estão distribuídos entre componentes e funções diferentes. O pacote de intercâmbio é versão 1, possui migrações e extensões, mas não possui vantagens como campo oficial.

## Problema

Uma ficha pode armazenar números aparentemente válidos sem demonstrar:

- quais vantagens foram compradas e em que graduação;
- quanto foi gasto por categoria;
- quanto resta do orçamento;
- quais limites de nível de poder foram avaliados;
- quais regras ainda não podem ser avaliadas porque o modelo não contém ataques ou estado de combate.

## Objetivos

1. Adicionar vantagens como entidade tipada da construção permanente.
2. Criar catálogo editorial de vantagens do livro-base com custo, categoria, graduação e resumo curto em paráfrase.
3. Centralizar o cálculo de pontos de poder em funções puras e testáveis.
4. Unificar as validações já existentes e produzir violações explicáveis.
5. Preservar fichas antigas, pacotes v1 e extensões desconhecidas.
6. Expor o custo e as violações na tela de status sem tornar a UI a fonte da regra.
7. Deixar explícito o que ainda não é avaliável por falta de modelo, especialmente ataque + efeito.

## Fora do escopo desta fatia

- Resolver combate, iniciativa, condições, dano, fadiga e pontos heroicos.
- Criar o inventário de equipamentos, veículos, quartéis ou construtos.
- Automatizar o comportamento de todas as vantagens em ações de combate.
- Criar um motor completo de efeitos de poder.
- Alterar regras do livro, permitir house rules implícitas ou bloquear a aprovação do mestre.

## Abordagens consideradas

### A — Campo livre e cálculo na tela

Adicionar uma lista textual de vantagens e ampliar o `AdvancedStatus`.

**Rejeitada:** é rápida, mas repete regra na UI, não valida IDs/custos e aumenta a dívida que esta fatia precisa remover.

### B — Domínio modular com ledger derivado

Criar tipos e catálogo de vantagens, uma função de economia e uma função agregadora de validação. Adaptar o contexto, mapper, intercâmbio e UI a esses serviços.

**Escolhida:** preserva a separação já usada em `modules/powers/domain`, permite TDD e deixa novos ativos conectarem-se ao ledger sem reescrever a tela.

### C — Motor completo de personagem e sessão

Adicionar vantagens, combate, condições, ativos, resolução de poderes e ferramentas de mestre em uma mesma mudança.

**Adiada:** tem dependências demais para uma única revisão e tornaria difícil atribuir falhas a um domínio específico.

## Design proposto para implementação

### 1. Domínio de vantagens

Criar `src/modules/advantages/domain/types.ts` com contratos separados entre definição editorial e aquisição da ficha:

```ts
export type AdvantageCategory = "combate" | "pericia" | "sorte" | "geral";

export interface AdvantageDefinition {
  id: string;
  name: string;
  category: AdvantageCategory;
  ranked: boolean;
  maxRanks?: number;
  costPerRank: 1;
  summary: string;
}

export interface AdvantageInstance {
  id: string;
  advantageId: string;
  ranks: number;
  notes?: string;
}
```

O catálogo deve ficar em `src/modules/advantages/catalog.ts`. Os resumos serão curtos e parafraseados. A regra mecânica completa de uma vantagem será marcada como manual até existir um resolvedor específico; o custo continua automatizável.

Invariantes da instância:

- `id` é único dentro da ficha;
- `advantageId` existe no catálogo;
- vantagem não graduada tem `ranks === 1`;
- vantagem graduada tem `ranks >= 1` e respeita `maxRanks` quando houver;
- uma definição só aparece uma vez na ficha; graduações são acumuladas em `ranks`;
- custo é `ranks * costPerRank`, sem custo persistido duplicado.

### 2. Modelo permanente e persistência

Adicionar `advantages: AdvantageInstance[]` a `CharacterDocument` e ao estado de `CharacterSheetContext`. O mapper de Firestore deve converter ausência para `[]`, permitindo que documentos antigos continuem legíveis. O contexto deve expor:

```ts
updateAdvantages(
  updater:
    | AdvantageInstance[]
    | ((previous: AdvantageInstance[]) => AdvantageInstance[]),
): void;
```

A atualização deve usar o mesmo mecanismo de dirty fields/autosave já usado por atributos, perícias e poderes, com a chave `advantages`.

### 3. Ledger e relatório de validação

Criar `src/modules/character-build/domain/economy.ts` e `validation.ts`.

```ts
export interface CharacterBudgetInput {
  powerLevel: number;
  extraPoints: number;
  attributes: Array<{ id: string; value: number }>;
  defenses: {
    aparar: number;
    esquiva: number;
    fortitude: number;
    resistencia: number;
    vontade: number;
  };
  skills: Array<{ value?: number; others?: number; isTemplate?: boolean }>;
  advantages: AdvantageInstance[];
  powers: Power[];
}

export interface PowerPointBreakdown {
  initial: number;
  spentByCategory: {
    attributes: number;
    defenses: number;
    skills: number;
    advantages: number;
    powers: number;
  };
  totalSpent: number;
  remaining: number;
}

export interface RuleViolation {
  code: string;
  path: string;
  severity: "error" | "warning" | "not-evaluable";
  message: string;
  actual?: number;
  limit?: number;
}

export interface CharacterBuildReport {
  budget: PowerPointBreakdown;
  violations: RuleViolation[];
}

export function calculatePowerPointBreakdown(
  input: CharacterBudgetInput,
): PowerPointBreakdown;

export function validateCharacterBuild(
  input: CharacterBudgetInput,
): CharacterBuildReport;
```

Regras de custo para esta versão:

- orçamento inicial: `powerLevel * 15 + extraPoints`;
- habilidades: `2` pontos por graduação;
- defesas: `1` ponto por ponto investido;
- perícias: `ceil(sum(value) / 2)`; `others` é bônus adicional e não compra graduações;
- vantagens: `1` ponto por graduação;
- poderes: reutilizar `calculatePowerTotalCost` sem duplicar a fórmula.

O relatório não deve persistir `totalSpent` nem `remaining`; ambos são derivados. `extraPoints` mantém a compatibilidade com o status atual e continua significando ajuste de orçamento, não pontos heroicos.

### 4. Validação agregada

`validateCharacterBuild` deve reunir, em ordem determinística:

1. orçamento excedido;
2. graduação e limites de vantagens;
3. limite de perícia já suportado pelo modelo;
4. pares de defesa já suportados pelo modelo;
5. limites de poder que podem ser calculados com os dados atuais, usando o alcance efetivo de `effectOptions` quando existir;
6. itens não avaliáveis por falta de dados, sem transformar ausência em aprovação silenciosa.

Os limites de ataque + efeito não devem ser falsamente calculados, pois o modelo atual não vincula um perfil de ataque a um poder. O relatório deve emitir `severity: "not-evaluable"` com mensagem clara até a futura fatia de ataques criar esse vínculo. A aprovação do mestre continua sendo uma decisão externa ao validador.

### 5. Intercâmbio e compatibilidade

O formato deve evoluir para uma versão 2 com migração explícita:

- pacote v1 migra para v2 adicionando `advantages: []` em cada personagem;
- pacote v2 exporta e valida vantagens;
- campos desconhecidos e `extensions` são preservados;
- versões futuras continuam sendo rejeitadas com erro legível;
- a migração é idempotente e não altera IDs de poderes existentes;
- a documentação do template informa o catálogo de vantagens, defaults, custo e o limite de automação.

Se a implementação concluir que a inclusão como campo opcional em v1 é mais segura, a decisão deve ser registrada antes do código e acompanhada de testes de round-trip. A versão canônica preferida é v2 porque o contrato oficial mudou.

### 6. Interface

Adicionar `src/components/pages/status/advantages/` com:

- lista filtrável de vantagens do catálogo;
- seleção/adicionar;
- controle de graduação somente quando permitido;
- remoção;
- notas livres;
- indicação de custo;
- mensagem acessível de duplicidade, graduação inválida e catálogo indisponível.

O `AdvancedStatus` deve consumir `CharacterBuildReport` e deixar de calcular o total de pontos de poder localmente. A tela deve exibir o detalhamento por categoria, saldo e violações, inclusive “não avaliável” quando faltar modelo de ataque.

### 7. Erros e compatibilidade de dados

- Documento sem `advantages` vira lista vazia no mapper.
- Vantagem desconhecida vinda do banco não deve ser descartada: deve aparecer como item não interpretado, gerar warning e permanecer no documento para round-trip.
- Importação com `advantageId` desconhecido deve falhar na validação estrutural se o pacote declarar que depende do catálogo oficial; uma extensão nomeada pode carregar vantagem de campanha sem alimentar o custo automático.
- O custo sempre deriva da definição atual. Se o catálogo mudar, a versão da definição deve ser registrada para futuras migrações.

## Testes obrigatórios

### Domínio

- custo de vantagem sem graduação igual a 1;
- custo de vantagem graduada igual ao número de graduações;
- rejeição de vantagem desconhecida, duplicada, zero ou acima do máximo;
- orçamento inicial do nível 10 igual a 150 antes de `extraPoints`;
- decomposição incluindo vantagens;
- saldo negativo emitido como violação;
- validação de pares de defesa e perícia preservada;
- alcance efetivo de `effectOptions` usado na validação do poder;
- ataque + efeito emitido como não avaliável quando não houver perfil de ataque.

### Persistência e UI

- documento antigo mapeado com `advantages: []`;
- edição marca `advantages` como dirty e agenda autosave;
- adicionar, graduar e remover vantagem atualiza o relatório;
- erro acessível não depende somente de cor ou tooltip;
- status continua exibindo poderes, perícias e defesas existentes.

### Intercâmbio

- v1 migra para v2 com defaults;
- v2 faz round-trip de vantagens e notas;
- vantagem desconhecida é preservada conforme a política escolhida;
- extensões desconhecidas sobrevivem ao round-trip;
- pacote futuro continua rejeitado.

## Rollout

1. Implementar e testar tipos/catálogo de vantagens.
2. Implementar economia/validação puras com testes vermelhos primeiro.
3. Adaptar tipos, mapper, contexto e fixtures existentes.
4. Migrar intercâmbio e template.
5. Integrar a UI de status.
6. Rodar typecheck, lint, testes focados, suíte completa e build.

## Decisões pendentes antes do plano

- Aprovar a evolução canônica do pacote para v2 ou exigir campo opcional compatível em v1.
- Confirmar se o catálogo inicial inclui todas as vantagens do livro-base com resumo manual ou se começa por um subconjunto explicitamente marcado.
- Definir se vantagens desconhecidas do banco aparecem como “não interpretadas” na UI ou somente no relatório.

## Relacionados

- [[03 Gaps - Economia, Vantagens e Avanço]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[05 Gaps - Poderes, Limites e Resolução]]
