# Resolvedor de Testes — Design

## Objetivo

Criar a primeira camada de resolução jogável de Mutantes & Malfeitores: um contrato puro para resolver um teste de d20 contra uma classe de dificuldade ou defesa, calcular total, margem, resultado e graus, e permitir rolagem real com fonte aleatória injetável.

Esta fatia é deliberadamente menor que um motor de combate. Ela fornece a regra central para futuras perícias, ataques, salvamentos e poderes, sem introduzir ainda estado de encontro, condições, dano ou histórico de ações.

## Evidência atual

O roller existente em `src/lib/dice-system/core.ts` suporta dados genéricos e usa `2d20` escolhendo o menor como configuração padrão. Os botões atuais de atributo, perícia e defesa passam explicitamente `1d20`, mas apenas exibem o total; não existe contrato para alvo, margem, grau ou consequência.

O novo motor não deve depender do comportamento padrão do roller genérico nem colocar alvo fictício nas telas existentes. Enquanto uma tela não fornecer CD/defesa, seu botão continua sendo uma rolagem informativa legada.

## Contrato de domínio

Criar `src/modules/check-resolution/domain/types.ts`:

```ts
export type CheckKind =
  | "pericia"
  | "ataque"
  | "salvamento"
  | "defesa";

export interface CheckModifier {
  label: string;
  value: number;
}

export interface CheckTarget {
  label: string;
  value: number;
  kind: "cd" | "defesa";
}

export interface CheckRequest {
  kind: CheckKind;
  d20: number;
  modifiers: readonly CheckModifier[];
  target: CheckTarget;
}

export interface ResolutionResult {
  request: CheckRequest;
  modifierTotal: number;
  total: number;
  margin: number;
  degree: number;
  outcome: "success" | "failure";
  explanation: string;
}
```

`d20` deve ser um inteiro de 1 a 20. Modificadores e alvo precisam ser números finitos. A função de domínio rejeita entradas inválidas com um erro explícito; não converte ausência em aprovação.

## Regra de resolução

Criar `resolveCheck(request: CheckRequest): ResolutionResult` em `src/modules/check-resolution/domain/resolve-check.ts`.

```text
modifierTotal = soma dos modifiers.value
total = d20 + modifierTotal
margin = total - target.value
outcome = success quando margin >= 0; failure caso contrário
degree = floor(margin / 5) + 1, quando margin >= 0
         -(floor(abs(margin) / 5) + 1), quando margin < 0
```

Assim, igualar o alvo é sucesso de primeiro grau; superar o alvo por 5 é segundo grau; falhar por 1 a 4 é falha de primeiro grau.

A explicação deve ser determinística e conter d20, modificadores, total, alvo, margem e grau. Ela serve para humanos, testes e futura interface de agente. A ordem dos modificadores recebidos deve ser preservada.

Esta fatia não implementa regras especiais de resultado natural 1/20, rerrolagem, ponto heroico, esforço extra, vantagem/desvantagem, condições ou consequências. Esses comportamentos serão adicionados quando houver contratos próprios e testes de regra.

## Adaptador de rolagem

Criar `src/modules/check-resolution/application/roll-check.ts`:

```ts
export type D20Roller = () => number;

export function rollCheck(
  request: Omit<CheckRequest, "d20">,
  rollD20?: D20Roller,
): ResolutionResult;
```

O adaptador usa uma única rolagem de vinte faces por padrão e delega todo cálculo para `resolveCheck`. A fonte de aleatoriedade deve ser injetável nos testes. O adaptador não deve importar React, toast ou alterar a ficha.

## Limite de integração nesta fatia

O resolvedor será exportado por `src/modules/check-resolution/index.ts` e coberto por testes de domínio e aplicação. Os botões existentes não serão convertidos ainda, pois seus fluxos não têm um alvo/CD explícito. A próxima fatia de UI deve fornecer contexto de teste e então consumir o mesmo `ResolutionResult`, sem duplicar fórmula.

## Critérios de aceite

- Um teste com d20, modificadores e CD retorna total, margem, sucesso/falha e grau corretos.
- Igualar o alvo produz sucesso de primeiro grau.
- Cada faixa adicional de 5 pontos altera o grau de forma previsível.
- Falhas de 1–4 pontos retornam primeiro grau negativo e falhas maiores acumulam graus negativos.
- d20 fora de 1–20, alvo não finito e modificador não finito são rejeitados.
- A ordem e os rótulos dos modificadores aparecem na explicação.
- `rollCheck` usa uma única rolagem d20 e aceita uma fonte determinística nos testes.
- O módulo não depende de React, Firebase ou estado persistido.
- O roller genérico existente e seus consumidores legados permanecem compatíveis.

## Fora de escopo

- iniciativa, rodada, turno e participantes;
- condições, dano, fadiga e recuperação;
- ataques com vínculo entre perfil e efeito;
- salvamentos com consequências;
- modificadores temporários e efeitos ativos;
- pontos heroicos e esforço extra;
- alteração do build permanente ou do ledger de pontos de poder;
- migração de todos os botões de rolagem atuais.

## Próxima dependência

Depois desta base, a próxima fatia deve adicionar uma superfície de teste com CD/defesa explícita e integrar uma perícia, antes de conectar ataques, salvamentos e condições. O estado de encontro deve continuar separado do `CharacterDocument`.
