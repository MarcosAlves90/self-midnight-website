# Modificadores temporários — Design

## Objetivo

Representar bônus e penalidades ativos de uma sessão e oferecer uma projeção compatível com `CheckModifier`. A camada deve ser suficiente para que futuras telas e regras componham um teste sem duplicar soma, escopo ou valor em componentes, poderes ou ficha permanente.

## Evidência atual

- `src/modules/check-resolution` já calcula d20, modificadores, alvo, margem e graus, mas recebe os modificadores prontos.
- `SessionState` já guarda condições, dano, fadiga, pontos heroicos e esforço extra por participante.
- O build de personagem e os modificadores de poderes representam custos/authoring permanentes; não devem receber efeitos circunstanciais da cena.

## Contrato de domínio

Adicionar em `src/modules/session-state/domain/types.ts`:

```ts
import type { CheckKind, CheckModifier } from "../../check-resolution/domain/types";

export interface TemporaryModifier {
  id: string;
  participantId: string;
  label: string;
  value: number;
  appliesTo?: readonly CheckKind[];
  source?: string;
}
```

Adicionar `temporaryModifiers: readonly TemporaryModifier[]` a `ParticipantSessionState` e os eventos:

```ts
| { type: "apply-temporary-modifier"; modifier: TemporaryModifier }
| {
    type: "remove-temporary-modifier";
    participantId: string;
    modifierId: string;
  }
```

Expor:

```ts
export function collectTemporaryModifiers(
  state: SessionState,
  participantId: string,
  kind: CheckKind,
): readonly CheckModifier[];
```

## Regras de transição

1. Um modificador tem ID globalmente único na sessão, participante, rótulo não vazio e valor inteiro finito. `source` é opcional, mas quando presente não pode ser vazio.
2. `appliesTo` omitido aplica-se a todos os tipos de teste; quando presente deve ser uma lista não vazia, sem duplicatas e contendo somente `pericia`, `ataque`, `salvamento` ou `defesa`.
3. Aplicar um modificador preserva a ordem de inserção e clona a lista/escopos. Remover um ID ausente é idempotente e retorna a mesma referência de estado.
4. `collectTemporaryModifiers` preserva a ordem, filtra por participante e tipo, e retorna somente `{ label, value }`, exatamente no formato aceito por `resolveCheck`. Nenhuma soma ou regra de grau é duplicada.
5. Estados legados que omitem `temporaryModifiers` são normalizados como lista vazia ao atravessar uma transição ou consulta. Campos presentes e inválidos são rejeitados.
6. IDs especiais de participante e modificador devem ser tratados como propriedades próprias; a implementação não pode ler protótipos JavaScript por acidente.

## Limites deliberados

- Não há duração automática nesta fatia; remoção é explícita. Duração em rodadas, condições que geram modificadores e efeitos sustentados ficam para a próxima fatia.
- Não altera `resolveCheck`, `CharacterDocument`, custo de poder, pontos heroicos ou orçamento de ações.
- Não registra histórico append-only nem decide precedência entre modificadores; a ordem de inserção é a ordem fornecida ao resolvedor.

## Critérios de aceite

- Participantes novos e estados migrados possuem lista vazia de modificadores.
- Aplicar, listar por tipo e remover preservam ordem, escopo e origem.
- O mesmo modificador não pode existir duas vezes na sessão.
- Valores, IDs, escopos, rótulos e fontes inválidos falham com erros explícitos.
- Consulta retorna somente modificadores aplicáveis e não modifica o estado.
- Estados e eventos permanecem imutáveis, inclusive escopos e listas aninhadas.
- `CheckKind` e `CheckModifier` são reutilizados do resolvedor; nenhuma fórmula é duplicada.
- Testes focados, typecheck, lint, suíte completa e build passam.

## Próxima dependência

Uma fatia posterior deve dar duração aos modificadores e projetar condições como modificadores derivados, além de registrar a origem em um log de cena.
