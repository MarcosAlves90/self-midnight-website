# Progress — Fortitude de Moribundo

## Spec

- [x] `docs/superpowers/specs/2026-09-03-moribund-recovery-design.md`
- [x] `docs/superpowers/plans/2026-09-03-moribund-recovery.md`

## TDD

- [x] Red: testar ausência, sucesso simples, estabilização, falha acumulada, morte e imutabilidade.
- [x] Green: adicionar `failureDegrees` à condição e validar o contador no estado de sessão.
- [x] Green: implementar Fortitude CD 15 e exportar a operação pelo barrel de consequências.
- [x] Refactor: substituir a instância de forma atômica, preservando id, origem e eventos explícitos.
- [x] Focado: 14 testes passaram no domínio e no barrel público.

## Gates

- [x] Suíte completa: 106 arquivos / 676 testes.
- [x] `npm run type`.
- [x] `npm run lint` — 0 erros; 4 avisos preexistentes de `import/no-anonymous-default-export`.
- [x] `npm run build`.
- [x] `git diff --check`.
- [x] Prettier dos arquivos novos da fatia.

## Implementação

- `executeMoribundFortitudeCheck` exige Moribundo antes da rolagem e usa Fortitude contra CD 15.
- Um grau de sucesso mantém a condição; dois removem a instância e estabilizam.
- Graus de falha são acumulados em `failureDegrees`; três graus substituem Moribundo por Morto permanente.
- A operação é explícita e não injeta aleatoriedade no avanço de turno.

## Publicação

- [x] Commit funcional: `7331b08 feat(combat): resolve moribund fortitude`.
- [x] Atualização das notas Obsidian em `6.1 [AI SYSTEM]`.
- [x] Commit documental e push deste fechamento.

## Próxima fatia

- Avaliar o agendamento de testes de Moribundo na virada de rodada, além dos contratos de Tratamento/Cura, sem automatizar rolagens fora de uma autorização explícita.
