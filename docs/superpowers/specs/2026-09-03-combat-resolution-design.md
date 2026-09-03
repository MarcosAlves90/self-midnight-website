# Resolução de ataques e salvamentos — Design

## Objetivo

Criar a primeira superfície jogável de combate sem acoplar a UI ou mutar sessão: um ataque usa uma rolagem contra uma Defesa e um salvamento usa uma rolagem contra uma CD. Ambos devem reutilizar `rollCheck` e retornar o contexto necessário para uma futura aplicação de dano, condição ou efeito.

## Evidência atual

- `src/modules/check-resolution` já resolve d20 + modificadores contra `CheckTarget`, mas não distingue a semântica de acerto, erro, resistência ou falha de resistência.
- `src/modules/encounter-state` tem participantes e ações; `src/modules/session-state` tem consequências, recursos e modificadores temporários.
- `Power` possui efeitos e graduações para autoria, mas não há contrato mínimo que ligue um uso a atacante, alvo, efeito e resolução.

## Regra do livro

- `LIVRO — Cap. 1, pp. 9–18; Cap. 8, pp. 177–194:` ataques são testes contra uma Defesa relevante; efeitos resistíveis exigem um teste de salvamento contra uma CD. O resultado do teste precisa permanecer distinguível da consequência posterior. A regra é registrada em paráfrase, sem prescrever aqui as fórmulas de cada efeito.

## Contrato de domínio

Criar `src/modules/combat-resolution/domain/types.ts`:

```ts
import type {
  CheckModifier,
  CheckTarget,
  ResolutionResult,
} from "../../check-resolution";

export interface AttackRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  modifiers: readonly CheckModifier[];
  targetDefense: CheckTarget & { kind: "defesa" };
}

export interface AttackResolution {
  request: AttackRequest;
  check: ResolutionResult;
  outcome: "hit" | "miss";
}

export type SavingThrowKind = "fortitude" | "resistencia" | "vontade";

export interface SavingThrowRequest {
  attackerId: string;
  targetId: string;
  effectId: string;
  save: SavingThrowKind;
  modifiers: readonly CheckModifier[];
  difficulty: CheckTarget & { kind: "cd" };
}

export interface SavingThrowResolution {
  request: SavingThrowRequest;
  check: ResolutionResult;
  outcome: "resisted" | "failed";
}
```

Expor `resolveAttack` e `resolveSavingThrow`, ambos aceitando `D20Roller` opcional.

## Regras de resolução

1. Os IDs de atacante, alvo e efeito devem ser strings não vazias. Rótulos de Defesa/CD também não podem ser vazios.
2. `resolveAttack` exige target `kind: "defesa"`, chama `rollCheck` exatamente uma vez com `kind: "ataque"` e converte `success` em `hit` e `failure` em `miss`.
3. `resolveSavingThrow` exige difficulty `kind: "cd"`, chama `rollCheck` exatamente uma vez com `kind: "salvamento"` e converte `success` em `resisted` e `failure` em `failed`.
4. O resultado mantém `ResolutionResult` completo; não duplica soma, margem, grau, explicação ou aleatoriedade.
5. Nenhuma função altera `Power`, `CharacterDocument`, `EncounterState` ou `SessionState`. O consumo da ação e a aplicação de consequência serão uma orquestração posterior.
6. Entradas vindas de JSON/runtime são validadas antes da rolagem sempre que possível; um roller inválido continua sendo rejeitado pelo resolvedor.

## Limites deliberados

- Não calcula CD de efeito, dano, resistência de dano, Aflição, condições, graus naturais 1/20 ou consequências.
- Não consome `actionsByParticipant`, não gasta ponto heroico e não persiste log.
- Não depende de React, Firebase, catálogo de efeitos ou um poder completo; `effectId` é apenas a âncora do contexto.

## Critérios de aceite

- Ataque determinístico contra Defesa retorna `hit`/`miss` e o resultado completo.
- Salvamento determinístico contra CD retorna `resisted`/`failed` e o resultado completo.
- Cada operação chama a fonte d20 uma única vez.
- Tipos de alvo trocados, IDs/rótulos vazios, roller inválido e modificadores inválidos falham.
- A ordem dos modificadores e a explicação do resolvedor são preservadas.
- Testes de domínio, typecheck, lint, suíte completa e build passam.

## Próxima dependência

Uma fatia posterior deve criar um perfil de efeito com CD/graduação e aplicar o resultado a `SessionState`, incluindo dano, Aflição e condições conforme o efeito escolhido.
