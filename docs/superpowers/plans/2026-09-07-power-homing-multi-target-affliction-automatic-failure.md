# Plano: retry Homing multi-alvo de Affliction

## Fatia

Adicionar um boundary de outcome para retries Homing multi-alvo de Affliction,
preservando o executor legado e expondo falha automática de resistência de
forma segura.

## Passos TDD

1. **RED — contrato público e falha automática**
   - importar a nova função/tipo no teste de Multiattack Affliction;
   - preparar fila com `targetCharacter` e sessão com `PRO` ausente;
   - afirmar `kind: "automatic-failure"`, attack hit, resistência/aplicação
     nulas, `absentAbilities`, nenhuma condição e alvo removido da fila;
   - afirmar que o roller só é consumido pelo ataque.
2. **RED — miss comum**
   - afirmar `kind: "resolved"`, miss preservado, attempt decrementado e alvo
     ainda pendente.
3. **GREEN — implementação mínima**
   - reutilizar `executePowerAttackWithAfflictionOutcome` como boundary do
     retry, promovendo `actionType` para `free`;
   - centralizar a atualização da fila: hit remove o alvo, miss mantém,
     attempts decrementa e o turno seguinte é recalculado;
   - remover a fila Homing simples apenas do payload publicado, sem duplicar
     estado.
4. **REFACTOR**
   - manter tipos aditivos e validações existentes;
   - expor a função no barrel e cobrir sua presença na API pública;
   - formatar apenas arquivos tocados.
5. **Verificação e publicação**
   - focused tests, regressão de módulos, suíte completa, typecheck, lint,
     build, diff check e revisão independente;
   - atualizar notas Obsidian, commit sem misturar artefatos externos e push
     para `origin/release/general`.

## Arquivos previstos

- `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-affliction.ts`
- `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`
- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`
