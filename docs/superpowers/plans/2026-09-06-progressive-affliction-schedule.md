# Plano — Agenda persistente de Aflição Progressiva

## Objetivo

Transformar a manutenção de Aflição Progressiva em uma agenda temporal
persistida no encontro, preservando a API explícita existente.

## Tarefas TDD/SDD

- [ ] Escrever o contrato da fila e o teste RED para vencimento no turno do
      alvo, deduplicação por ocorrência e consumo exato.
- [ ] Escrever o teste RED de integração: estado do encontro mantém a agenda,
      executa no alvo e re-agenda após falha.
- [ ] Escrever o teste RED do ataque unitário que publica a agenda após uma
      aplicação inicial progressiva.
- [ ] Implementar tipos, eventos, reducer e integração de avanço de turno.
- [ ] Implementar criação da agenda no resultado do ataque e exportações.
- [ ] Rodar focused tests, suíte completa, typecheck, lint, Prettier, build e
      `git diff --check`.
- [ ] Atualizar Obsidian, índice, mapa, backlog, tarefas e diário.
- [ ] Commitar e publicar em `origin/release/general`.

## Fora do escopo

Persistência remota, UI, replay completo, recuperação do terceiro grau e
Progressiva em compositores que já a rejeitam.
