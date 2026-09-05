# SDD — Side Effect em Nullify

## Autoridade

- Fonte primária: _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 174, PDF em inglês fornecido pelo usuário.
- A regra específica de `Nullify` diz que, ao falhar em nulificar um efeito,
  o usuário pode sofrer um backlash ou outro efeito colateral; o custo é
  `-1` por graduação.
- A tabela geral de flaws, p. 198, confirma `Side Effect` como falha de
  `-1` a `-2` por graduação e descreve a falha de usar o efeito como gatilho.

## Gap observado

- O catálogo já expõe o flaw comum `efeito-colateral`, mas os executores de
  `Nullify` não deixam essa falha observável no resultado.
- O livro não define qual é o backlash, seu salvamento, grau, duração ou
  frequência. Aplicar dano, condição ou complicação automaticamente seria uma
  regra inventada pelo motor.

## Decisão

- Adicionar `PowerNullifySideEffectHandoff`, um resultado serializável que
  identifica a tentativa falha e os pares `targetId`/`effectId` que exigem
  adjudicação posterior.
- O handoff terá `adjudication: "pending"` e `modifierId:
"efeito-colateral"`; ele não aplica consequência nem altera encontro ou
  sessão.
- A tentativa singular emite o handoff quando o ataque erra ou quando a
  oposição não nulifica o efeito.
- Simultaneous emite um único handoff por uso: no miss, inclui todos os efeitos
  explícitos; após o ataque, inclui apenas os efeitos com `not-nullified`.
- Area emite um único handoff por uso com apenas os alvos selecionados que
  têm efeito e falham na oposição. `unaffected`, `not-selected`, `nullified`
  e `randomized` não são falhas elegíveis para este resultado.
- A agregação por uso em Simultaneous/Area é uma decisão de produto para evitar
  multiplicar uma adjudicação narrativa sem apoio no texto do livro; o adapter
  pode expandir os pares em consequências distintas depois.

## Invariantes e limites

- Validação de request continua falhando antes de ação e rolagem; não há
  handoff para request inválido ou alvo incompatível.
- O handoff mantém a ordem determinística dos alvos/efeitos fornecidos e não
  deduz efeitos, alvos ou regras a partir de nomes.
- `Side Effect` não transforma falha em sucesso, não cria retry e não altera a
  regra de `Effortless`, `Randomize`, `Selective` ou `Sustained`.
- O mestre/adaptador permanece responsável por decidir se o backlash acontece
  e por escolher sua mecânica; UI, persistência e replay ficam fora desta
  fatia.

## Aceitação

1. A constante pública identifica `efeito-colateral` sem alterar o catálogo
   comum existente.
2. Singular retorna handoff em miss e em oposição perdida, mas não em
   `nullified`.
3. Simultaneous preserva a resolução por efeito e agrega apenas falhas no
   handoff.
4. Area preserva `unaffected`/`not-selected` sem handoff e agrega apenas
   falhas de alvos afetados.
5. O handoff é informativo, serializável e não modifica estado de encontro ou
   sessão.
6. Testes focados, regressão, typecheck, lint, build, Prettier e diff check
   passam antes da publicação.
