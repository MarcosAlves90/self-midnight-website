# Design: scheduler persistente para outcome de Homing Affliction

**Data:** 2026-09-07  
**Fatia:** scheduler/ledger/replay do retry Homing multi-alvo de Affliction  
**Status:** aprovado para implementação

## Contexto

`advanceEncounterTurn` já consome schedules persistentes de Homing multi-alvo,
executa um grupo por request compartilhado e re-enfileira os targets que ainda
possuem `homing`. O ramo de Affliction, porém, usa o executor legado e retorna
somente `PowerHomingMultiTargetAfflictionResult`; a falha automática produzida
por uma ficha com Absent Ability desaparece do resultado do turno.

## Fonte normativa

O PDF inglês _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6, p. 192,
define o timing de Homing: uma nova checagem no começo do próximo turno, com
ação livre, no máximo uma checagem por rodada, e encerramento do lock quando a
tentativa acerta ou perde o lock. A persistência do motor deve reproduzir esse
timing; o formato do resultado é decisão de arquitetura do código.

## Contrato

Adicionar a `AdvanceEncounterTurnResult`:

```ts
homingMultiTargetAfflictionOutcomes:
  readonly PowerHomingMultiTargetAfflictionOutcomeResult[];
```

O campo legado `homingMultiTargetAfflictions` continua contendo apenas os
resultados `resolved` já publicados, evitando quebra de consumidores. O novo
campo carrega todos os resultados do grupo, inclusive `automatic-failure`.

O scheduler deve:

1. consumir o schedule devido uma única vez;
2. executar o retry com o executor outcome-aware e ação livre;
3. publicar o resultado automático sem aplicar condição/grau sintético;
4. re-enfileirar somente `result.use.homing` do ramo `resolved` ou
   `result.homing` do ramo automático;
5. não re-enfileirar quando o alvo foi atingido e o budget terminou;
6. preservar agrupamento, IDs/occurrences e budget compartilhado existentes.

## Não objetivos

- alterar o formato do ledger salvo;
- re-rolar ataque ou resistência;
- transformar o campo legado em uma união incompatível;
- mudar Damage, Weaken ou outros schedulers;
- decidir novas consequências de Affliction para falha automática.

## Verificação

- RED: teste de turno agendado espera novo campo, `automatic-failure`, uma
  rolagem, ausência de condição e schedule consumido sem requeue;
- GREEN: testes existentes de retry normal/miss continuam passando;
- regressão de `encounter-session-state`, `encounter-state` e `power-uses`,
  suíte completa, typecheck, lint, build e diff check.
