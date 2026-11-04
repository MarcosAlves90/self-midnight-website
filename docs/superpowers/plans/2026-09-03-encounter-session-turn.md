# Plano — transição de turno com estado de sessão

## Task 1 — Definir o contrato público

- Criar o módulo `encounter-session-state` e seus tipos de request/result.
- Escrever testes para início do próximo turno, aplicação única da fadiga, avanço de duração no limite da rodada, estado parcial e imutabilidade.

## Task 2 — Compor os agregados existentes

- Delegar a troca a `applyEncounterEvent`.
- Delegar fadiga a `applySessionEvent`.
- Delegar durações a `advanceSessionDurations` apenas quando a rodada avançar.
- Não copiar validações nem regras internas dos agregados.

## Task 3 — Verificar e registrar

- Rodar testes focados, suíte completa, typecheck, lint, build e `git diff --check`.
- Atualizar o vault Obsidian com regra, evidência, limites e links.
- Fechar o ledger SDD e publicar somente em `origin/release/general`.
