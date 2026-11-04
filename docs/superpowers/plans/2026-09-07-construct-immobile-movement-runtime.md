# Plano: bloqueio de movimento para Construct imóvel

## Objetivo

Aplicar no runtime de ações a regra do Cap. 7 segundo a qual Construct sem
Strength e Agility não pode mover-se, sem bloquear controles remotos ou toda
ação física por inferência.

## Fatias de implementação

1. Escrever RED em `session-movement-restriction.test.ts` para o par ausente e
   em `consume-encounter-action.test.ts` para o gasto rejeitado.
2. Alterar `getSessionMovementRestriction` para reconhecer os dois IDs ausentes
   em conjunto, reutilizando `hasSessionAbsentAbility`.
3. Rodar foco, typecheck, lint, suíte, build, Prettier e diff check.
4. Atualizar Obsidian, commitar e publicar em `release/general`.

## Critério de aceite

Uma sessão de Construct `strength-agility` retorna `immobile`; tentar consumir
uma ação `move` falha antes de alterar o encontro. Participantes sem o par
completo continuam compatíveis, e ações não-movement não ganham bloqueio novo.
