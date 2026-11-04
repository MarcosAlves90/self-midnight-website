# Design: estado de encontro — iniciativa e turnos

**Data:** 2026-09-02
**Status:** aprovado para implementação
**Dependências:** `check-resolution`, `session-state`

## Objetivo

Criar a primeira camada de orquestração de uma cena: participantes, iniciativa, rodada e cursor do turno. O estado deve viver fora do `CharacterDocument` e fora do componente React que futuramente o exibirá.

## Evidência e limites

- A pesquisa em `6.1 [AI SYSTEM]` registra que o conflito é organizado em rodadas e turnos e que a iniciativa e os tipos de ação determinam o que pode acontecer em cada turno (Cap. 1, pp. 16–18; Cap. 8, pp. 177–181).
- O site ainda não possui rota, tipo ou serviço de encontro; a ficha só representa o build permanente e o `session-state` recém-criado representa consequências por participante.

Esta fatia não implementa orçamento de ações, ataques, salvamentos, modificadores temporários, condições, dano, fadiga, histórico persistido ou UI. Ela entrega o cursor determinístico que essas regras poderão consumir.

## Contrato

```ts
interface EncounterParticipant {
  id: string;
  label: string;
  initiative: number;
  tiebreaker?: number;
}

interface EncounterState {
  id: string;
  started: boolean;
  round: number;
  participants: Readonly<Record<string, EncounterParticipant>>;
  initiativeOrder: readonly string[];
  activeParticipantId: string | null;
}

type EncounterEvent =
  | { type: "add-participant"; participant: EncounterParticipant }
  | { type: "remove-participant"; participantId: string }
  | { type: "set-initiative"; participantId: string; initiative: number; tiebreaker?: number }
  | { type: "start-encounter" }
  | { type: "advance-turn" };

createEncounterState(id): EncounterState;
applyEncounterEvent(state, event): { state: EncounterState; changed: boolean };
```

## Invariantes

1. Todas as transições são puras e não mutam estado, evento ou dados aninhados.
2. IDs e rótulos não são vazios; cada participante tem ID único.
3. Iniciativa e desempate são inteiros finitos; o desempate ausente vale zero apenas para a ordenação.
4. A ordem é iniciativa decrescente, desempate decrescente e ID crescente como último critério determinístico.
5. Antes do início, `round` é `0` e o participante ativo é `null`; iniciar exige ao menos um participante e define rodada `1` no primeiro da ordem.
6. A composição do roster e a iniciativa só podem mudar antes do início; isso preserva o cursor depois que a cena começa.
7. Avançar o último participante retorna ao primeiro e incrementa a rodada.
8. Remover participante inexistente e iniciar um encontro já iniciado são operações idempotentes; avançar antes de iniciar e iniciar sem participantes são erros explícitos.

## Decisões

- `initiativeOrder` é armazenada junto do cursor porque a posição ativa precisa ser reproduzível; toda alteração pré-início recalcula a ordem na mesma transição.
- A ordenação usa apenas dados explícitos, sem `Date.now`, aleatoriedade ou dependência da ordem de inserção.
- O encontro referencia IDs de participantes, enquanto condições/dano/fadiga permanecem no `session-state`; a composição entre os dois será feita por uma camada de aplicação posterior.

## Critérios de aceite

- Testes unitários cobrem criação, ordenação, desempates, início, avanço, wrap de rodada, alterações pré-início, bloqueio pós-início, idempotência, validação e imutabilidade.
- O domínio não importa React, Firebase, `CharacterDocument` ou serviços de persistência.
- A API pública é importável por barrel.
- Typecheck, lint, suíte completa, build e `git diff --check` passam.

## Gaps preservados

- Ainda não há ações disponíveis/gastas, modificadores temporários, efeitos sustentados, condições agregadas ao encontro, logs append-only, sincronização ou persistência.
- A regra do empate de iniciativa é uma decisão técnica determinística até existir uma regra de desempate configurável no motor.
