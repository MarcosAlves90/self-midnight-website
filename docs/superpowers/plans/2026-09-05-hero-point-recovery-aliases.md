# Plano: aliases de recuperação por ponto heroico

## Objetivo

Fazer `executeHeroPointRecovery` aceitar as serializações inglesas da regra de
`Recover`, sem alterar a semântica dos registros compostos nem o contrato de
ledger.

## Execução TDD

- [x] adicionar casos RED para `dazed`, `fatigued`, `stunned` e `exhausted`;
- [x] adicionar regressão explícita para `abatido`/`staggered`;
- [x] executar o teste focado e registrar as falhas observadas;
- [x] ampliar os catálogos mínimos da operação;
- [x] executar GREEN e conferir que o payload do downgrade permanece intacto;
- [x] rodar regressão completa, typecheck, lint, build, Prettier e diff check;
- [x] atualizar o vault Obsidian e os índices de backlog;
- [x] fazer commit e push em `origin/release/general`.

## Arquivos esperados

- `src/modules/hero-point-uses/domain/execute-hero-point-recovery.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts`
- `src/modules/hero-point-uses/domain/types.ts`, apenas se o contrato exigir;
- nota de pesquisa e ledgers em `6.1 [AI SYSTEM]`.

## Invariantes

- um ponto heroico por execução;
- estado de entrada imutável;
- downgrade sempre canônico em `fatigado`;
- `staggered`/`abatido` não são tratados como `Dazed` isolado;
- nenhuma mudança em `record-fatigue` ou em `pendingExtraEffortFatigue`.
