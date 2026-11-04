# SDD — Area em Nulificar

## Autoridade

- Fonte primária: _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  pp. 173 e 190–191, PDF em inglês fornecido pelo usuário.
- A regra geral de `Area` remove o teste de ataque, preenche a área e dá ao
  alvo uma oportunidade de resistência Dodge; a regra específica de `Area
Nullify` determina um único teste do poder comparado às oposições dos alvos.
- Alvos que não possuem efeitos que o poder consegue Nulificar não são
  afetados.

## Gap observado

- O motor só executa Nulificar singular ou Simultaneous, ambos dependentes de
  um alvo de ataque.
- Não existe contrato para vários participantes na área, para o teste único
  compartilhado ou para o resultado `unaffected` de quem não tem efeito
  elegível.
- A geometria da área não existe no agregado de encontro e não deve ser
  inventada no executor de resolução.

## Decisão

- Adicionar `executePowerNullifyArea` com `actorId`, lista ordenada de alvos e
  `targetEffect` opcional por alvo. A ausência do efeito representa alvo
  presente na área, mas sem efeito aplicável.
- Consumir uma ação padrão e rolar o teste de Nulificar uma única vez; cada
  efeito fornecido recebe uma oposição independente contra esse mesmo total.
- Reusar `PowerNullifyTarget` para a descrição do efeito e o mesmo cálculo de
  resistência/descritornormal de Nulificar.
- Retornar `unaffected`, `not-nullified`, `nullified` ou `randomized` por alvo.
  Randomize continua sendo handoff para o mestre; não criar Concentration
  nesta fatia.
- O adapter fornece a área, a ordem dos alvos e os efeitos elegíveis; o
  domínio não consulta geometria nem sessão.

## Invariantes e limites

- Lista de alvos não vazia, IDs não vazios e únicos.
- Um único d20 do poder; um d20 de oposição por efeito fornecido, além de
  desempate quando necessário.
- Alvo sem `targetEffect` não rola oposição e retorna `unaffected`.
- `Area` é obrigatório; `Simultaneous` e `Concentration` ficam fora para não
  misturar semânticas ainda não modeladas. `Randomize` pode ser usado por
  alvo, sem ledger de supressão.
- Geometria, Dodge da área, duração móvel/fixa, Selective, UI, persistência e
  replay completo permanecem fora desta fatia.

## Aceitação

1. A operação exige o extra genérico `area` e ação padrão.
2. O teste do poder é realizado uma vez para todos os efeitos elegíveis.
3. Alvos sem efeito retornam `unaffected` sem oposição.
4. Oposições independentes retornam sucesso/falha por alvo.
5. `Randomize` produz handoff sem ledger de Concentração.
6. Testes focados, regressão, typecheck, lint, build, Prettier e diff check
   passam antes da publicação.
