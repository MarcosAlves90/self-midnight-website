# Power Nullify Selective Implementation Plan

> Executar em TDD e publicar somente em `origin/release/general`; manter
> `origin/main` intocada.

## Objetivo

Adicionar seleção explícita e auditável de alvos ao núcleo de Area Nullify,
sem acoplar a resolução à geometria da área.

## Tarefas

### 1. SDD e RED

- [x] Registrar fonte, gap, decisão, limites e aceitação no SDD.
- [x] Adicionar testes para seleção obrigatória, IDs inválidos, alvo
      `not-selected` e compatibilidade sem Selective.
- [x] Executar a suíte focada e confirmar falhas antes da produção.

### 2. Contrato e execução

- [x] Adicionar `selectedTargetIds`, o resultado `not-selected` e o marcador
      `selected` por alvo.
- [x] Validar seleção antes da ação/roller e compartilhar um único d20 entre
      os alvos selecionados.
- [x] Preservar `unaffected` para efeitos ausentes e `Randomize` apenas para
      alvos selecionados.

### 3. Verificação e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, build, Prettier e diff
      check.
- [x] Atualizar o vault Obsidian com fonte, implementação, limites e hash.
- [x] Commitar com Conventional Commit e publicar somente em
      `origin/release/general`.

## Evidência

- RED: 6 falhas por seleção não validada e ausência de `not-selected`.
- GREEN: 78 testes focados no executor; 41 no barrel público.
- Regressão: 178 arquivos / 1.436 testes.
- Gates: `npm run type`, `npm run lint`, `npm run build`, Prettier e
  `git -c core.whitespace=cr-at-eol diff --check` aprovados.
- Publicação do código: `d64aaaf` em `origin/release/general`; `origin/main`
  permanece intocada.
