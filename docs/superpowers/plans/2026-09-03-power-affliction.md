# Plano — Aflição derivada das opções do poder

## Task 1 — Especificar a projeção

- Definir o contrato de uso sem duplicar o salvamento configurado no efeito.
- Escrever testes para defaults, opções válidas, estágio selecionado, resistência, ids de instância e rejeições pré-rolagem.

## Task 2 — Compor os resolvedores existentes

- Projetar as opções do efeito `aflicao` para `AfflictionStage[]` e `SavingThrowKind`.
- Delegar rolagem/ação a `executePowerSavingThrow`.
- Delegar escolha/aplicação a `applyAfflictionStage`.

## Task 3 — Verificar e registrar

- Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e `git diff --check`.
- Atualizar o vault Obsidian e fechar o ledger SDD.
- Publicar somente em `origin/release/general`.
