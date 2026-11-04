# Plano: escopo de grupo na observação de quebra Homing

## Fatia

Transportar e validar a identidade `groupId` de retries Homing multi-alvo no
claim de lock break, com matching exato e compatibilidade conservadora para
observações legadas.

## TDD

1. RED: criar testes do contrato de observação para aceitar grupo, rejeitar
   grupo vazio/grupo em ocorrência unitária e distinguir grupo A de B.
2. RED: cobrir a quebra de schedule multi-alvo com grupo incompatível (não
   remove) e grupo exato (remove).
3. GREEN: adicionar o campo opcional e a identidade de validação em
   `homing-lock.ts`.
4. GREEN: passar `schedule.groupId` aos quatro reducers de break e manter o
   fallback sem grupo apenas para schedules legados sem grupo.
5. REFACTOR: revisar mensagens, exports e documentação sem alterar o reducer
   para inferir fatos observáveis.

## Validação

- foco de `homing-lock`/schedules/encounter state;
- regressão de `power-uses`, `encounter-state` e
  `encounter-session-state`;
- `npm test`, `npm run type`, `npm run lint`, `npm run build`, Prettier e
  `git -c core.whitespace=cr-at-eol diff --check`;
- confirmar publicação apenas em `origin/release/general` e `origin/main`
  preservada.
