# Plan: Vantagem Teamwork em Team Checks

> **Execution note:** execute cada tarefa em ordem e confirme o RED/GREEN
> antes de avançar.

**Objetivo:** fazer o motor aplicar a vantagem Teamwork ao check dos ajudantes
em Team Checks, preservando o líder normal e a agregação por graus.

**Fonte:** PDF inglês, Cap. 1 p. 16 e Cap. 5 p. 140.

**Arquivos principais:**

- `src/modules/advantages/domain/ids.ts`
- `src/modules/advantages/catalog.ts`
- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-character-teamwork.ts`
- `src/modules/skill-resolution/domain/resolve-character-teamwork.test.ts`
- `src/modules/extra-effort-uses/domain/execute-extra-effort-teamwork.test.ts`

## Tarefa 1 — RED do domínio

- Adicionar casos para ajudante com e sem a vantagem, líder com a vantagem,
  ID desconhecido e graduação zero.
- Verificar o modificador `+5`, o total do ajudante, a agregação derivada e a
  imutabilidade.
- Confirmar que os testes falham porque o request ainda não transporta a
  vantagem e o resolver ainda não projeta o bônus.

## Tarefa 2 — Contrato canônico

- Criar e exportar o ID `TEAMWORK_ADVANTAGE_ID` a partir do módulo de
  vantagens.
- Adicionar `advantages?: readonly AdvantageInstance[]` ao participante de
  Skill, preservando requests legados.

## Tarefa 3 — Projeção do check

- Reconhecer a vantagem somente para ajudantes.
- Acrescentar `{ label: "Trabalho em equipe", value: 5 }` ao check do ajudante.
- Não aplicar o bônus ao líder nem somá-lo diretamente ao líder.
- Executar foco e regressão até GREEN.

## Tarefa 4 — Integração e gates

- Cobrir a composição com Esforço Extra sem duplicar o `+5`.
- Executar `skill-resolution`, `extra-effort-uses`, suíte integral,
  typecheck, lint, build, Prettier e diff check.
- Atualizar Obsidian, revisar diff, criar commit e apresentar antes do push.
