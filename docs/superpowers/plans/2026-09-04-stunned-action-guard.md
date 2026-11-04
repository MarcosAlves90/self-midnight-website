# Plano: guarda de ação para Atordoado

## Fatia

- [x] Confirmar Stunned e sua precedência no PDF primário.
- [x] Adicionar testes para identificação, precedência e bloqueio de todos os
  tipos de ação.
- [x] Executar RED antes da implementação.
- [x] Expandir a leitura centralizada de restrições.
- [x] Aplicar a guarda antes de spend-action sem mutação parcial.
- [x] Executar GREEN, suíte e validações estáticas.
- [x] Atualizar o ledger do SDD e o Obsidian.
- [x] Commitar e publicar na origin/release/general.

## Critério de aceite

Atordoado não consome nenhuma ação quando há SessionState, incluindo free e
reaction; Tonto mantém sua regra atual e chamadas sem sessão continuam
compatíveis.
