# Task 1 — Catálogo tipado de vantagens

## Implementação

- Criados `AdvantageCategory`, `AdvantageDefinition` e `AdvantageInstance` conforme o contrato da especificação.
- Criado catálogo indexado por IDs estáveis, com categorias combate, perícia, sorte e geral.
- Todas as definições usam `costPerRank: 1`; vantagens graduadas podem declarar `maxRanks`.
- Criados `getAdvantageDefinition` e `validateAdvantageDefinition` como pontos únicos de consulta e validação básica.
- Os resumos são curtos, em português e descritivos; nenhuma regra especial foi automatizada.

## Arquivos

- `src/modules/advantages/domain/types.ts`
- `src/modules/advantages/catalog.ts`
- `src/modules/advantages/index.ts`
- `src/modules/advantages/catalog.test.ts`

## Evidência TDD

- RED: `npm test -- --run src/modules/advantages/catalog.test.ts` falhou porque o módulo `./catalog` ainda não existia.
- GREEN: após a implementação, os quatro testes passaram.
- REFACTOR: lookup e validação foram centralizados no módulo do catálogo, sem alterar outros domínios.

## Comandos e resultados

- `npm test -- --run src/modules/advantages/catalog.test.ts` — passou: 1 arquivo, 4 testes.
- `npm run type` — passou: `tsc --noEmit` sem erros.
- `npm test` — passou: 33 arquivos, 95 testes.

Os avisos existentes do Vite/Node sobre APIs deprecated não causaram falhas.

## Self-review

- Escopo limitado aos arquivos da Task 1 e este relatório.
- Documentos de checkout já modificados em `docs/superpowers/specs/...` e `docs/superpowers/plans/...` foram preservados e não serão incluídos no commit.
- Não foram adicionadas dependências nem mecânicas automáticas de vantagens.
- O contrato literal usa `costPerRank: 1`; a validação runtime também rejeita custo diferente, definições incompletas e `maxRanks` inválido.

## Preocupações

- A lista de nomes-base foi representada com um conjunto inicial de vantagens e resumos editoriais. Regras detalhadas, pré-requisitos e efeitos continuam fora do escopo desta fatia, conforme o brief.
