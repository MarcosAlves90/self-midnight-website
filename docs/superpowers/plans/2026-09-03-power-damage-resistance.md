# Plano — Resistência derivada do efeito Dano

## Task 1 — Especificar o fluxo

- Adicionar testes vermelhos para acerto, erro, resistência, graduação efetiva e efeito inválido.
- Confirmar que a Resistência não consome orçamento de ação.

## Task 2 — Compor os resolvedores existentes

- Delegar ataque a `executePowerAttack`.
- Derivar CD `15 + rank` do `PowerEffectProfile`.
- Delegar o salvamento a `resolveSavingThrow`, sem chamar `consumeEncounterAction` novamente.

## Task 3 — Verificar e registrar

- Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e `git diff --check`.
- Atualizar o vault Obsidian e fechar o ledger SDD.
- Publicar somente em `origin/release/general`.
