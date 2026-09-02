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

## Fix round 1

### Alterações

- `src/modules/advantages/catalog.ts`: expandido o catálogo de 13 para 41 definições identificáveis nas listas-base de combate, perícia, sorte e geral; mantidos IDs estáveis, resumos curtos, custo 1 PP e limites explícitos quando aplicáveis.
- `src/modules/advantages/catalog.ts`: removido o `Record<string, AdvantageDefinition>` da superfície pública; o catálogo agora preserva chaves conhecidas e `getAdvantageDefinition(string)` retorna `AdvantageDefinition | undefined`.
- `src/modules/advantages/catalog.ts`: validação runtime passou a verificar categoria fechada e `ranked` booleano, além das regras anteriores.
- `src/modules/advantages/catalog.test.ts`: adicionadas asserções de conjuntos representativos por categoria, mínimo de tamanho, metadados obrigatórios e entradas malformadas.

### Testes cobrindo os achados

- Cobertura de nomes: os testes exigem múltiplos nomes de cada categoria e falham se a maior parte de uma categoria for removida.
- Cobertura estrutural: cada entrada exige ID, nome, categoria, `ranked`, `costPerRank: 1` e resumo; definições graduadas e não graduadas continuam distintas e limites são verificados.
- Cobertura de tipo/lookup: o acesso por ID desconhecido é exercitado via `getAdvantageDefinition` e produz `undefined` em runtime; a superfície direta não usa index signature genérico.
- Cobertura runtime: categoria desconhecida e `ranked` não booleano são rejeitados.

### Comandos e resultados exatos

- `npm test -- --run src/modules/advantages/catalog.test.ts` — passou: 1 arquivo, 5 testes.
- `npm run type` — passou: `tsc --noEmit` sem erros.
- `npm test` — passou: 33 arquivos, 96 testes.

Os comandos emitiram apenas os avisos preexistentes de depreciação do Vite/Node; nenhum aviso virou falha.

### Self-review

- Alterados apenas `src/modules/advantages/catalog.ts`, `src/modules/advantages/catalog.test.ts` e este relatório.
- Os documentos não commitados em `docs/superpowers/specs/2026-09-02-character-economy-design.md` e `docs/superpowers/plans/2026-09-02-character-economy.md` foram preservados e excluídos do commit.

## Fix round 3

### Alterações

- `src/modules/advantages/catalog.ts`: substituído o mapa público por `AdvantageCatalog = Record<string, AdvantageDefinition | undefined>`, sem depender de `noUncheckedIndexedAccess`; o lookup por função mantém a união opcional.
- `src/modules/advantages/catalog.test.ts`: adicionado `expectTypeOf` para afirmar em compilação que `advantageCatalog["unknown-id"]` é `AdvantageDefinition | undefined`; mantidas as verificações runtime de ID desconhecido e dos IDs `ferramentas_aprimoradas` e `ferramentas_improvisadas`.
- Ajustados os testes para narrarem explicitamente a opcionalidade de acessos diretos ao mapa.

### Comandos e resultados exatos

- `npm test -- --run src/modules/advantages/catalog.test.ts` — passou: 1 arquivo, 6 testes.
- `npm run type` — passou: `tsc --noEmit` sem erros.
- `npm test` — passou: 33 arquivos, 97 testes.

Os comandos emitiram somente os avisos preexistentes de depreciação do Vite/Node.

### Self-review

- Alterados apenas `src/modules/advantages/catalog.ts`, `src/modules/advantages/catalog.test.ts` e este relatório.
- O contrato público não usa `Record<string, AdvantageDefinition>` nem depende de configuração do compilador para tornar o índice opcional.
- Os IDs `ferramentas_aprimoradas` e `ferramentas_improvisadas` permanecem presentes.
- Os documentos não commitados em `docs/superpowers/specs/2026-09-02-character-economy-design.md` e `docs/superpowers/plans/2026-09-02-character-economy.md` foram preservados e excluídos do commit.
- Nenhuma dependência foi adicionada; não foram implementadas mecânicas especiais.

### Preocupações

- A identificação de nomes e máximos segue o conjunto documentado no material de pesquisa disponível; efeitos detalhados e pré-requisitos continuam deliberadamente fora do catálogo editorial.

## Fix round 2

### Alterações

- `src/modules/advantages/catalog.ts`: a superfície exportada agora usa `AdvantageCatalog`, com chaves conhecidas e índice explícito `AdvantageDefinition | undefined`; `getAdvantageDefinition` mantém a mesma união segura.
- `src/modules/advantages/catalog.ts`: restaurado o ID persistido `ferramentas_aprimoradas`, preservando compatibilidade com fichas existentes e mantendo também `ferramentas_improvisadas`.
- `src/modules/advantages/catalog.test.ts`: adicionada cobertura de acesso direto desconhecido e regressão para `ferramentas_aprimoradas`.

### Comandos e resultados exatos

- `npm test -- --run src/modules/advantages/catalog.test.ts` — passou: 1 arquivo, 5 testes.
- `npm run type` — passou: `tsc --noEmit` sem erros.
- `npm test` — passou: 33 arquivos, 96 testes.

Os comandos emitiram somente os avisos preexistentes de depreciação do Vite/Node.

### Self-review

- Alterados apenas `src/modules/advantages/catalog.ts`, `src/modules/advantages/catalog.test.ts` e este relatório.
- O lookup de ID arbitrário é explicitamente opcional no contrato público e foi verificado em runtime como `undefined`.
- O ID legado `ferramentas_aprimoradas` resolve para uma definição válida e não foi removido do catálogo.
- Os documentos não commitados em `docs/superpowers/specs/2026-09-02-character-economy-design.md` e `docs/superpowers/plans/2026-09-02-character-economy.md` foram preservados e excluídos do commit.
