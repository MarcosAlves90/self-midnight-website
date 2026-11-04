# Ciclo de vida de efeitos de sessão — Design

## Objetivo

Completar o ciclo de vida temporal do estado de sessão para que condições e modificadores temporários possam expirar de forma determinística. A fatia adiciona um avanço explícito de duração, encerramento de cena e recuperação, preservando as APIs existentes.

## Evidência atual

- `ConditionInstance` já possui `ConditionDuration` e `advanceConditionDurations` decrementa durações em rodadas.
- `TemporaryModifier` já pode ser aplicado/removido, mas ainda não possui duração nem caminho de expiração.
- `SessionState` também mantém fadiga pendente de esforço extra; a nova API não deve aplicar esse custo implicitamente ao avançar duração.

## Regra do livro

- `LIVRO — Cap. 1, pp. 17–22; Cap. 8, pp. 182–194:` condições e efeitos podem durar uma quantidade de rodadas, uma cena, até recuperação ou permanentemente. O término da duração remove o estado circunstancial; fadiga e recuperação têm decisões próprias. Esta nota resume a regra sem transcrição extensa.

## Contrato de domínio

Adicionar `duration?: ConditionDuration` a `TemporaryModifier` e expor:

```ts
export function advanceSessionDurations(state: SessionState): SessionState;
export function endSessionScene(state: SessionState): SessionState;
export function recoverSessionState(state: SessionState): SessionState;
```

## Regras de transição

1. `advanceSessionDurations` clona todos os participantes, decrementa durações `rounds` de condições e modificadores e remove itens com uma rodada restante. Durações `scene`, `until-recovery` e `permanent` permanecem.
2. `endSessionScene` remove somente condições e modificadores com duração `scene`; todo o restante permanece, inclusive `pendingFatigue`.
3. `recoverSessionState` remove somente condições e modificadores `until-recovery`; não zera dano, fadiga ou custo pendente automaticamente.
4. As três funções são puras: não alteram o estado recebido, listas, origens ou objetos de duração. Com estado vazio, retornam uma nova estrutura coerente; a função de evento continua sendo a API para transições auditáveis.
5. `advanceConditionDurations` permanece exportada e preserva seu contrato legado de avançar apenas condições. A nova função é o caminho explícito para avançar condições e modificadores juntos.
6. Estados legados sem `temporaryModifiers` continuam equivalentes a uma lista vazia. Durações presentes e inválidas são rejeitadas por aplicação ou avanço, não descartadas silenciosamente.

## Limites deliberados

- Não há relógio global, `setTimeout`, data/hora ou mutação automática.
- Não há log append-only, persistência, autorização, UI ou importação de `EncounterState`.
- Recuperação não interpreta graus de salvamento nem calcula cura; apenas expira itens marcados `until-recovery`.

## Critérios de aceite

- Modificadores podem ser criados com todas as variantes de duração válidas.
- Avanço conjunto decrementa e remove corretamente condições e modificadores em rodadas.
- Encerramento de cena e recuperação removem somente a variante correspondente.
- Durações permanentes e de outros ciclos são preservadas.
- As APIs antigas continuam passando; estados/eventos não são mutados.
- Campos aninhados e IDs especiais continuam seguros.
- Testes focados, typecheck, lint, suíte completa e build passam.

## Próxima dependência

Uma fatia posterior pode criar efeitos sustentados e derivar modificadores a partir de condições catalogadas, além de registrar cada expiração no histórico da sessão.
