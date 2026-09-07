# Plano: guarda de ataque físico para Construct imóvel

## Objetivo

Impedir ataques de poder classificados como físicos para Construct sem Strength
e Agility, preservando ataques mentais, requests legados e a exceção de
Dexterity para controles remotos.

## Fatias de implementação

1. Escrever RED em `session-attack-restriction.test.ts` e
   `execute-power-attack.test.ts` para par ausente, ataque físico e mental.
2. Estender `getSessionAttackRestriction`/`assertSessionAttackAllowed` com
   `actionNature` opcional e encaminhá-la em `executePowerAttack`.
3. Rodar foco, typecheck, lint, suíte, build, Prettier e diff check.
4. Atualizar Obsidian, commitar e publicar em `release/general`.

## Critério de aceite

Um Power Attack físico de participante com `FOR/AGI` ausentes falha antes do
d20 com mensagem determinística; o mesmo participante pode executar um Power
Attack mental e requests sem natureza continuam compatíveis.
