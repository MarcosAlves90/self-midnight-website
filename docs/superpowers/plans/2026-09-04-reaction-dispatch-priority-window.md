# Plano: prioridade e janela de seleção de reaction dispatch

## Objetivo

Oferecer seleção pura, determinística e limitada a uma janela explícita para workers que processam reaction dispatches.

## Fatiamento TDD/SDD

- [x] Registrar contrato no design e no backlog do Obsidian.
- [x] Adicionar testes RED para prioridade, empate, janela, autorização e ausência de candidato.
- [x] Adicionar metadado opcional de prioridade com validação e compatibilidade legada.
- [x] Rejeitar retry com metadado conflitante.
- [x] Implementar consulta pura do próximo dispatch.
- [x] Exportar tipos e consulta públicos.
- [x] Rodar suíte focada e suíte completa.
- [x] Rodar typecheck, lint, build, Prettier e `git diff --check`.
- [ ] Atualizar o vault Obsidian e publicar em `origin/release/general`.

## Restrições

- Não colocar relógio ou TTL no reducer.
- Não chamar claim, executor ou roller durante seleção.
- Não interpretar prioridade técnica como regra de Mutantes & Malfeitores.
- Usar Conventional Commit em inglês.
