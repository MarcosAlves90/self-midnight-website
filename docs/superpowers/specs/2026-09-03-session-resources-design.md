# Recursos de sessão — Design

## Objetivo

Adicionar ao núcleo puro de sessão os dois recursos que fecham o próximo circuito de decisão de Mutantes & Malfeitores: pontos heroicos e esforço extra. A fatia deve representar saldo, gasto, concessão, limite de uma vez por turno e custo de fadiga sem alterar o `CharacterDocument`, o orçamento permanente ou a UI.

## Evidência atual

- `src/modules/session-state` já mantém condições, dano e fadiga cumulativos em transições imutáveis.
- `src/modules/encounter-state` identifica o participante ativo e fornece a base para um `turnKey` estável, mas ainda não deve ser importado pelo estado de sessão.
- O código de personagem possui `extraPoints`, que é orçamento de construção/status e não substitui pontos heroicos de sessão.

## Regra do livro

- `LIVRO — Cap. 1, pp. 19–22:` o esforço extra é uma ação livre limitada a uma vez por turno; concede um benefício escolhido e gera fadiga posteriormente. Pontos heroicos são um recurso da sessão, separado de pontos de poder, gasto em usos como nova tentativa, inspiração, edição de cena, repelir efeito e recuperação, e pode ser concedido quando uma complicação entra em jogo.
- Esta especificação registra a regra em paráfrase. A conversão detalhada de cada benefício em rolagem, efeito, condição ou edição de cena fica para contratos posteriores.

## Contrato de domínio

Adicionar em `src/modules/session-state/domain/types.ts`:

```ts
export type HeroPointPurpose =
  | "reroll"
  | "inspiration"
  | "edit-scene"
  | "negate-effect"
  | "recovery";

export type ExtraEffortBenefit =
  | "action"
  | "bonus"
  | "power"
  | "power-stunt"
  | "save"
  | "reroll"
  | "speed"
  | "strength";

export interface ExtraEffortState {
  usedTurnKey: string | null;
  pendingFatigue: number;
}

export interface ParticipantSessionState {
  conditions: readonly ConditionInstance[];
  damage: number;
  fatigue: number;
  heroPoints: number;
  extraEffort: ExtraEffortState;
}
```

Adicionar a `SessionEvent`:

```ts
| { type: "grant-hero-point"; participantId: string; source: "complication" }
| { type: "spend-hero-point"; participantId: string; purpose: HeroPointPurpose }
| {
    type: "use-extra-effort";
    participantId: string;
    turnKey: string;
    benefit: ExtraEffortBenefit;
  }
| { type: "apply-extra-effort-fatigue"; participantId: string }
```

## Regras de transição

1. Um participante novo começa com `heroPoints: 1`, fadiga pendente zero e nenhum `usedTurnKey`. Isso representa o ponto heroico inicial da sessão sem escrever nada no build permanente.
2. `grant-hero-point` concede exatamente um ponto e exige `source: "complication"`.
3. `spend-hero-point` exige participante existente, propósito válido e saldo positivo; decrementa exatamente um ponto. O evento registra a intenção de uso no contrato, mas não simula ainda a nova rolagem, edição de cena ou recuperação.
4. `use-extra-effort` exige participante existente, `turnKey` não vazio e benefício válido. Se `turnKey` for igual ao último usado pelo participante, falha com erro explícito. Caso contrário, grava o turno e incrementa `pendingFatigue` em um.
5. `apply-extra-effort-fatigue` aplica todo o custo pendente à trilha de fadiga e zera o pendente. Sem custo pendente, retorna `changed: false` e preserva a mesma referência de estado.
6. Estados legados que omitem `heroPoints` ou `extraEffort` são normalizados com os defaults acima ao atravessar uma transição. Valores presentes, mas inválidos, são rejeitados; não são mascarados.
7. Todas as transições clonam o participante e os objetos aninhados. O estado recebido, o evento e suas estruturas não podem sofrer mutação.

## Limites deliberados

- O estado de sessão não conhece `EncounterState`; o chamador fornece um `turnKey` derivado do encontro.
- Não há conversão entre tipos de ação, implementação dos benefícios, catálogo de complicações, log append-only, sincronização, autorização ou UI.
- Não há limite máximo de pontos heroicos nesta fatia.

## Critérios de aceite

- Participantes novos recebem um ponto heroico e estado de esforço extra vazio.
- Conceder por complicação incrementa um ponto; gastar decrementa e não permite saldo zero.
- Propósitos, fontes, IDs, turn keys e benefícios inválidos são rejeitados.
- O mesmo participante pode usar esforço extra em turn keys diferentes, mas não duas vezes no mesmo turno.
- O uso gera exatamente uma fadiga pendente; a aplicação posterior a move para `fatigue` e é idempotente.
- Estados legados são migrados sem apagar condições/dano/fadiga; estados parcialmente corrompidos falham.
- A ordem dos eventos antigos, suas respostas e o barrel público continuam funcionando.
- Testes focados, typecheck, lint, suíte completa e build passam.

## Próxima dependência

Uma fatia posterior deve conectar `HeroPointPurpose` e `ExtraEffortBenefit` a `ResolutionResult`, `EncounterState` e `SessionState`, além de registrar cada uso em histórico auditável.
