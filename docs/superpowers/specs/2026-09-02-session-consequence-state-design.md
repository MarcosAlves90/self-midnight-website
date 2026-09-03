# Design: estado de consequências de sessão

**Data:** 2026-09-02  
**Status:** aprovado para implementação  
**Dependência:** `check-resolution`

## Objetivo

Criar o primeiro núcleo de estado temporário da plataforma para representar consequências de uma cena sem gravá-las no `CharacterDocument` nem espalhar regras pelos componentes React.

Esta fatia cobre o contrato e as transições puras de:

- condições ativas com identificador, componentes, origem, duração e estágio;
- dano como registro numérico cumulativo da sessão;
- fadiga como nível numérico cumulativo da sessão;
- aplicação/remoção de condição, registro de dano/fadiga e avanço de duração.

## Evidência e limites

- A pesquisa em `6.1 [AI SYSTEM]` registra que condições combinadas alteram ação, defesa, movimento, consciência e resposta, e que mudam durante a cena (Cap. 1, pp. 17–19).
- A mesma pesquisa registra que dano e fadiga são consequências/eventos que podem produzir condições e exigir recuperação (Cap. 8, pp. 182–194; Cap. 1, pp. 19–20).
- O código atual não possui estado permanente tipado para esses conceitos; `CharacterDocument.status` é aberto e as telas não têm ciclo de encontro.

Nesta fatia não serão codificados os graus específicos de salvamento de dano, os modificadores de cada condição, recuperação, ataques, salvamentos, iniciativa ou UI. Essas regras dependem do próximo circuito jogável e devem consumir este contrato, não ser duplicadas nele.

## Contrato proposto

```ts
type ConditionDuration =
  | { kind: "rounds"; remaining: number }
  | { kind: "scene" }
  | { kind: "until-recovery" }
  | { kind: "permanent" };

interface ConditionInstance {
  id: string;
  participantId: string;
  conditionId: string;
  label: string;
  components: readonly string[];
  source?: string;
  duration?: ConditionDuration;
  stage?: number;
}

interface ParticipantSessionState {
  conditions: readonly ConditionInstance[];
  damage: number;
  fatigue: number;
}

interface SessionState {
  participants: Readonly<Record<string, ParticipantSessionState>>;
}

type SessionEvent =
  | { type: "apply-condition"; condition: ConditionInstance }
  | { type: "remove-condition"; participantId: string; conditionInstanceId: string }
  | { type: "record-damage"; participantId: string; amount: number; source?: string }
  | { type: "record-fatigue"; participantId: string; amount: number; source?: string };

applySessionEvent(state, event): { state: SessionState; changed: boolean };
advanceConditionDurations(state): SessionState;
```

## Invariantes

1. As funções não mutam o estado ou o evento recebido.
2. Identificadores de participante, condição e instância não podem ser vazios.
3. `components` precisa ter ao menos um item não vazio.
4. `stage`, `remaining`, `amount`, `damage` e `fatigue` são inteiros não negativos; estágio e quantidade de evento são positivos.
5. Condições iguais podem coexistir: a instância é identificada por um `id` globalmente único no estado, evitando deduplicação implícita, colisões entre participantes e perda de origem.
6. Remover instância inexistente é uma operação idempotente e retorna `changed: false`.
7. Avançar uma duração de uma rodada remove a condição quando o restante chega a zero; durações de cena, recuperação e permanentes não mudam nessa operação.
8. Registrar dano ou fadiga cria o participante se ele ainda não estiver no estado e soma apenas a quantidade validada.

## Decisões de arquitetura

- O estado de sessão é separado do build permanente para que dano, fadiga e condições temporárias não alterem pontos de poder ou a ficha exportada.
- O domínio recebe eventos explícitos e retorna uma transição pequena (`state` + `changed`), deixando log, persistência, autorização e UI para camadas posteriores.
- Dano e fadiga são trilhas neutras nesta primeira fatia. A conversão de um grau de salvamento em condições é responsabilidade da próxima regra de consequência, que usará `check-resolution`.
- A API usa `Readonly` e cópias estruturais para ser segura em React, testes determinísticos e futura sincronização.

## Critérios de aceite

- Testes unitários cobrem estado inicial, aplicação, remoção, coexistência, validações, soma de dano/fadiga, avanço e imutabilidade.
- Um evento inválido falha com mensagem determinística.
- O domínio é importável por barrel público e não depende de React, Firebase ou `CharacterDocument`.
- Typecheck, lint, suíte completa e build passam.

## Riscos conhecidos

- Sem o catálogo de regras de condições, `components` são dados declarativos; ainda não alteram modificadores ou ações.
- O estado não tem persistência nem histórico de eventos. Isso será decidido junto do estado de encontro e permissões.
- O número de dano não substitui a regra de salvamento; ele prepara o armazenamento para que essa regra seja adicionada sem mudar o build.
