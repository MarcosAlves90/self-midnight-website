# Design: resultado seguro para retry Homing multi-alvo de Affliction

**Data:** 2026-09-07  
**Fatia:** retry de Homing multi-alvo de Affliction  
**Status:** aprovado para implementação

## Contexto

O motor já cria uma fila de retries Homing para cada alvo que erra em um
Multiattack de Affliction. O executor persistido usa o caminho legado
`executePowerAttackWithAffliction`, portanto não expõe a falha automática
quando a ficha do alvo não possui a habilidade usada no teste de resistência.
Além disso, o executor consome um attempt e decide a permanência na fila por
`attack.execution.resolution.outcome`, mas não há um resultado discriminado
para consumidores distinguirem uma falha automática de uma resolução comum.

## Fonte normativa

O PDF inglês _Mutants & Masterminds Deluxe Hero's Handbook_, cap. 6,
seção “Homing” (p. 192 no PDF textual), define que cada rank concede outra
checagem, que ainda há no máximo uma checagem por rodada, e que o retry exige
somente uma ação livre. A mesma seção encerra o lock quando a Homing perde o
alvo por concealment, é countered antes de acertar ou acerta outro alvo.

Aplicação ao motor: uma falha automática acontece depois de o ataque acertar o
alvo, mas a resistência não é aplicada; por isso o alvo atingido sai da fila
Homing, o attempt é consumido uma única vez e nenhum estágio, condição,
Progressive, Secondary ou Concentration é agendado. Essa decisão é uma
interpretação do boundary já existente de `Affliction`; ela não altera a
regra normativa de Homing.

## Contrato

Adicionar, sem quebrar o executor legado:

```ts
executeHomingMultiTargetPowerAttackWithAfflictionOutcome(...)
```

O retorno será uma união:

- `kind: "resolved"` com `use: PowerHomingMultiTargetAfflictionResult` para
  miss ou resistência normal;
- `kind: "automatic-failure"` com os metadados de resistência automática
  (`savingThrow`, `absentAbilities`, `consequence`, `explanation`), o ataque
  realizado, a sessão/eventos produzidos e o próximo estado opcional da fila.

Em qualquer ramo:

1. a validação e o turno ativo permanecem os mesmos;
2. exatamente um attempt é consumido;
3. miss mantém o alvo pendente;
4. hit normal ou falha automática remove apenas o alvo selecionado;
5. o próximo `nextTurnKey` é calculado uma vez a partir do encounter resultante;
6. o resultado interno nunca publica a fila Homing simples criada pelo
   executor de Affliction, pois a fila multi-alvo é a fonte de verdade.

## Não objetivos

- não alterar a regra de Homing por concealment/countered;
- não mudar o executor legado nem o scheduler persistido nesta fatia;
- não re-rolar ataques, saves ou consumir um segundo attempt;
- não criar novos efeitos de domínio ou persistência.

## Invariantes e riscos

- a fila só aceita usos do mesmo actor, power e effect e IDs únicos;
- a falha automática não grava condições nem agendas de efeitos posteriores;
- o budget compartilhado continua sendo `attemptsRemaining` da fila;
- manter o caminho legado evita regressão para consumidores que já esperam o
  resultado não-discriminado;
- o risco principal é confundir “ataque atingiu, resistência não pôde ser
  feita” com “ataque errou”; os testes cobrirão ambos os estados.

## Verificação

- RED: teste de retry automático com `PRO` ausente, sem segundo roll de save,
  remoção do alvo e ausência de condições;
- GREEN: teste de miss preservando alvo e consumindo somente um attempt;
- regressão nos módulos de power-uses/combat e suíte completa, typecheck,
  lint, build e `git diff --check`.
