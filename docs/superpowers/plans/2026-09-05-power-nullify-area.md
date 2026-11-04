# Power Nullify Area Implementation Plan

> Executar em TDD e publicar somente em `origin/release/general`; manter
> `origin/main` intocada.

## Objetivo

Adicionar a resolução central de Area Nullify com um único teste de poder,
oposições por alvo e fronteira explícita para geometria.

## Tarefas

### 1. SDD e RED

- [x] Registrar fonte, gap, decisão, limites e aceitação no SDD.
- [x] Adicionar testes de requisito Area, teste único, alvo sem efeito e
      oposições independentes.
- [x] Executar a suíte focada e confirmar falhas antes da produção.

### 2. Contrato e execução

- [x] Adicionar request/resultados de Area Nullify e exportação pública.
- [x] Consumir ação padrão e compartilhar um único d20 do poder.
- [x] Retornar `unaffected` sem oposição e resolver os demais alvos em ordem.

### 3. Interações delimitadas

- [x] Integrar Randomize por alvo sem criar supressão/Concentration.
- [x] Manter geometria, Dodge, duração e Selective fora desta fatia.

### 4. Verificação e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, build, Prettier e diff
      check.
- [x] Atualizar o vault Obsidian com fonte, implementação, limites e hash.
- [x] Commitar com Conventional Commit e publicar somente em
      `origin/release/general`.

## Evidência

- RED: 6 falhas por executor/exportação ausentes.
- GREEN: 72 testes focados no executor; 41 no barrel público.
- Regressão: 178 arquivos / 1.430 testes.
- Gates: `npm run type`, `npm run lint`, `npm run build`, Prettier e
  `git -c core.whitespace=cr-at-eol diff --check` aprovados.
- Publicação: código em `4f3eec8` na `origin/release/general`; SDD e plano
  serão publicados neste commit documental.
