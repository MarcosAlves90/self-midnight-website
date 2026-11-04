# Plan: Teamwork de Esforço Extra e Absent Ability

> **Execution note:** execute cada tarefa em ordem e valide o RED/GREEN antes
> de avançar.

**Objetivo:** integrar o outcome contextual de Teamwork ao caller de Esforço
Extra, encaminhando a sessão pós-custo a todos os participantes sem duplicar a
regra de Absent Ability ou alterar a agregação elegível.

**Fonte:** PDF inglês, Cap. 1 pp. 16 e 19; Cap. 3 p. 109.

**Arquivos principais:**

- `src/modules/extra-effort-uses/domain/execute-extra-effort-teamwork.ts`
- `src/modules/extra-effort-uses/domain/execute-extra-effort-teamwork.test.ts`
- `src/modules/extra-effort-uses/domain/types.ts`
- `src/modules/extra-effort-uses/index.test.ts`

## Tarefa 1 — RED nos contratos públicos e no caller

- Atualizar os testes para esperar `CharacterTeamworkCheckOutcome` discriminado.
- Adicionar casos de líder ausente, ajudante ausente e ambos ausentes.
- Verificar zero d20, falhas por papel/índice, fadiga, bônus seletivo e
  imutabilidade.
- Executar o foco e confirmar falha porque o caller ainda usa o resolver
  legado ou não passa a sessão.

## Tarefa 2 — Integrar o outcome contextual

- Importar `resolveCharacterTeamworkCheckOutcome`.
- Aplicar `bonus.session` ao líder e a todos os ajudantes antes do preflight.
- Manter o modificador somente no participante selecionado.
- Alterar o tipo público de `resolution` para o outcome discriminado.
- Executar foco novamente até GREEN.

## Tarefa 3 — Regressão e barrel

- Ajustar asserções públicas para o ramo `resolved`.
- Executar `extra-effort-uses` e `skill-resolution`.
- Confirmar que a agregação elegível e as validações anteriores permanecem.

## Tarefa 4 — Gates e documentação

- Executar suíte integral, typecheck, lint, build, Prettier e diff check.
- Atualizar o Obsidian com regra, decisão de não inventar graus, evidência,
  testes, limites, commit e próximo gap.
- Revisar o diff e criar commit sem misturar outras fatias.
- Apresentar a fatia antes do push.
