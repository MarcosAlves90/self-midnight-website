# Plano: journal determinístico de eventos de encontro

## Fatia 1 — contrato em TDD

- [x] Inspecionar `EncounterEvent`, `applyEncounterEvent`, agendas e journal
      de sessão.
- [x] Escrever testes que falhem para replay/serialização da agenda
      progressiva e classificação de writes.

## Fatia 2 — implementação mínima

- [x] Criar `encounter-event-journal.ts` com envelope versionado, validação,
      ordenação, clone, parse/serialize e replay.
- [x] Exportar a API pelo módulo `encounter-state`.

## Fatia 3 — verificação e publicação

- [x] Rodar testes focados, suite, typecheck, lint, build, Prettier e diff
  check.
- [x] Atualizar a base Obsidian com evidência e limites.
- [x] Commitar e publicar em `origin/release/general`, preservando
  `origin/main`.
