# Design: ações disponíveis por turno

**Data:** 2026-09-03
**Status:** aprovado para implementação
**Dependências:** `encounter-state`

## Objetivo

Estender o estado de encontro com um orçamento explícito de ações para o participante ativo. O orçamento deve ser reiniciado quando o participante recebe um novo turno e consumido por eventos puros, sem depender de componentes ou de mutação da ficha permanente.

## Evidência e limites

- A pesquisa em `6.1 [AI SYSTEM]` registra que rodadas e turnos delimitam o conflito e que tipos de ação determinam o que pode acontecer em cada turno (Cap. 1, pp. 16–18; Cap. 8, pp. 177–181).
- O `EncounterState` atual já possui cursor de iniciativa, rodada e participante ativo, mas ainda não registra ações gastas.

Esta fatia usa os três slots básicos `standard`, `move` e `free`, cada um com uma unidade inicial. Ela não implementa conversão entre ações, ações de rodada completa, reações, múltiplas ações livres, manobras, ataques, salvamentos, esforço extra ou UI. Esses comportamentos serão regras consumidoras do orçamento.

## Contrato

```ts
type EncounterActionType = "standard" | "move" | "free";

interface ActionBudget {
  standard: number;
  move: number;
  free: number;
}

interface EncounterState {
  // campos existentes...
  actionsByParticipant: Readonly<Record<string, ActionBudget>>;
}

type EncounterEvent =
  | { type: "spend-action"; participantId: string; actionType: EncounterActionType }
  // eventos existentes...
```

## Invariantes

1. Cada participante começa um turno com `{ standard: 1, move: 1, free: 1 }`.
2. Somente o participante ativo pode gastar uma ação.
3. Uma ação sem saldo falha explicitamente e não altera o estado.
4. Ao avançar para o próximo participante, somente o orçamento do novo participante é reiniciado; os demais permanecem como projeção do turno corrente/anterior.
5. O orçamento nunca fica negativo e só contém inteiros não negativos.
6. Ações consumidas são uma preocupação do encontro e não alteram `CharacterDocument`, pontos de poder ou `session-state`.
7. Todas as transições preservam imutabilidade estrutural e validam IDs/tipos vindos de runtime.

## Decisões

- O orçamento usa slots explícitos em vez de um contador genérico para manter a saída legível e permitir regras futuras por tipo.
- Não há conversão implícita entre slots nesta fatia; qualquer exceção deverá ser um evento/regra nomeado, evitando que a camada de estado esconda regra de sistema.
- O domínio permanece agnóstico a React, Firebase e persistência.

## Critérios de aceite

- Iniciar um encontro cria orçamento para todos os participantes.
- Gastar standard/move/free reduz apenas o slot correto do ativo.
- Gastar fora do turno, sem saldo ou com evento inválido falha deterministicamente.
- Avançar turno reinicia o novo ativo e mantém o cursor/rodada corretos.
- Testes cobrem imutabilidade, estado antigo sem aliasing e chaves especiais.
- Barrel público, typecheck, lint, suíte completa, build e `git diff --check` passam.

## Gaps preservados

- O slot `free: 1` é um limite técnico inicial; múltiplas ações livres e regras de troca ainda precisam de contrato próprio.
- Não há registro append-only de ações nem integração com `ResolutionEvent`.
