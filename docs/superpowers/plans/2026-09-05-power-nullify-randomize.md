# Power Nullify Randomize Implementation Plan

> Executar em TDD e publicar somente em `origin/release/general`; manter
> `origin/main` intocada.

## Objetivo

Representar `Randomize` como uma saída explícita e serializável para a
adjudicação posterior de `Uncontrolled`, sem simular comportamento não
definido pelo livro.

## Tarefas

### 1. SDD e RED

- [x] Registrar fonte, gap, decisão, limites e aceitação no SDD.
- [x] Adicionar testes de catálogo, resultado singular, Simultaneous e falhas.
- [x] Executar a suíte focada e confirmar falhas antes da produção.

### 2. Catálogo e contrato

- [x] Adicionar `randomizar-nulificar` com custo `0` por graduação.
- [x] Adicionar `randomized` e o handoff `randomizedEffect` aos resultados.
- [x] Exportar a constante e o tipo pela API pública.

### 3. Execução

- [x] Emitir handoff somente após ataque e oposição vencidos.
- [x] Aplicar o comportamento por alvo em Simultaneous.
- [x] Não criar supressão/Concentration para alvos randomizados.

### 4. Verificação e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, build, Prettier e diff
      check.
- [x] Atualizar o vault Obsidian com fonte, implementação, limites e hash.
- [x] Commitar com Conventional Commit e publicar somente em
      `origin/release/general`.

## Evidência

- RED: 4 falhas antes da produção: catálogo, constante pública e dois
  resultados sem o handoff.
- GREEN: 3 arquivos e 111 testes focados; regressão com 178 arquivos e 1.420
  testes.
- Gates: typecheck, lint (0 erros e 4 avisos preexistentes), build (18/18
  páginas), Prettier e `git diff --check` passaram.
- Publicação: `00b5e62` em `origin/release/general`; `origin/main` intocada.
