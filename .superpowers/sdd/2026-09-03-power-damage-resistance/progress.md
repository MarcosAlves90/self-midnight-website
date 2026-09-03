# Progress — Dano deriva Resistência

## Spec

- [x] `docs/superpowers/specs/2026-09-03-power-damage-resistance-design.md`
- [x] `docs/superpowers/plans/2026-09-03-power-damage-resistance.md`

## TDD

- [x] Red: cobrir acerto, erro, Resistência, rank efetivo, rejeição de efeito e imutabilidade.
- [x] Green: implementar `executePowerAttackWithDamageResistance` sem duplicar ataque, salvamento ou consumo de ação.
- [x] Refactor: manter a validação explícita, o retorno imutável e a exportação pública do módulo.
- [x] Focado: 15 testes passaram em `execute-power-attack-damage-resistance.test.ts` e `power-uses/index.test.ts`.

## Gates

- [x] Suíte completa: 103 arquivos / 656 testes.
- [x] `npm run type`.
- [x] `npm run lint` — sem erros; os avisos estruturais preexistentes permanecem documentados no histórico.
- [x] `npm run build`.
- [x] `git diff --check`.
- [x] Prettier dos novos arquivos da fatia.

## Implementação

- `executePowerAttackWithDamageResistance` aceita somente o efeito `dano`.
- O ataque consome a ação padrão e a Resistência é resolvida apenas em `hit`, com CD `15 + rank` efetivo.
- `effectOptions.dano.rank` prevalece sobre o rank global quando válido.
- A fatia retorna a resolução de Resistência, mas não aplica ainda os quatro graus de Dano.

## Publicação

- [x] Commit funcional: `d4af999 feat(power-uses): resolve damage resistance`.
- [x] Atualização das notas Obsidian em `6.1 [AI SYSTEM]`.
- [x] Commit documental e push.

## Próxima fatia

- Tipar e aplicar os quatro graus de falha de Dano, incluindo a penalidade cumulativa de salvamentos subsequentes, sem acoplar a política de Dano ao aplicador genérico de Aflição.
