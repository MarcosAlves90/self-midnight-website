# Progress — Consequências de Resistência contra Dano

## Spec

- [x] `docs/superpowers/specs/2026-09-03-damage-resistance-consequences-design.md`
- [x] `docs/superpowers/plans/2026-09-03-damage-resistance-consequences.md`

## TDD

- [x] Red: cobrir filtro por origem, falhas de 1–4 graus, escalada, duração por turnos e imutabilidade.
- [x] Green: implementar a política específica de Dano e conectá-la ao executor ataque → Resistência.
- [x] Green: adicionar `ConditionDuration.kind = turns` e avançá-la no fim do turno do participante correto.
- [x] Refactor: manter consequências de Dano separadas de Aflição e filtrar penalidades sem contaminar outros salvamentos.
- [x] Focado: 29 testes passaram nos módulos de Dano, sessão, encontro e barris públicos.

## Gates

- [x] Suíte completa: 105 arquivos / 669 testes.
- [x] `npm run type`.
- [x] `npm run lint` — sem erros; os avisos estruturais preexistentes permanecem no histórico.
- [x] `npm run build`.
- [x] `git diff --check`.
- [x] Prettier dos arquivos novos da fatia.

## Implementação

- Falha em um grau cria uma penalidade `-1` com origem `damage-resistance` e duração `until-recovery`.
- Dois graus criam Tonto com duração por turnos; três criam Abatido; quatro criam Incapacitado.
- Falhas posteriores escalam Abatido → Incapacitado → Moribundo → Morto.
- A trilha substitui somente condições próprias de Dano e preserva condições de outras origens.
- `collectTemporaryModifiers` ganhou filtro opcional de origem; o executor usa apenas penalidades da trilha de Dano.

## Publicação

- [x] Commit funcional: `2ed459a feat(combat): apply damage resistance consequences`.
- [x] Atualização das notas Obsidian em `6.1 [AI SYSTEM]`.
- [x] Commit documental e push deste fechamento.

## Próxima fatia

- Implementar recuperação/estabilização de estados de Dano e revisar a semântica operacional das condições, mantendo o log e a persistência como fronteiras explícitas.
