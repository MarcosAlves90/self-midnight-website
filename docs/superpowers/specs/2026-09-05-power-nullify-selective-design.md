# SDD — Selective em Area Nullify

## Autoridade

- Fonte primária: _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  pp. 173 e 196, PDF em inglês fornecido pelo usuário.
- A regra específica diz que `Selective`, quando aplicado a `Area Nullify`,
  permite escolher quais alvos na área são afetados, deixando outros de fora.
- A tabela de extras confirma custo de +1 por graduação para `Selective`.

## Gap observado

- `executePowerNullifyArea` já resolve alvos fornecidos pelo adapter, mas
  processa todo efeito elegível da lista.
- O request não carrega a escolha do usuário e o resultado não distingue um
  alvo deliberadamente excluído de um alvo sem efeito aplicável.

## Decisão

- Adicionar `selectedTargetIds` opcional ao request de Area. O adapter fornece
  a lista de participantes na área; a seleção continua sendo uma decisão
  explícita da operação, sem cálculo de geometria no domínio.
- Com `Selective`, exigir uma lista de IDs única e limitada aos alvos da área;
  alvos fora da lista retornam `not-selected` sem resistência ou oposição.
- Sem `Selective`, manter o contrato legado quando a lista não for enviada e
  rejeitar uma seleção parcial explícita, evitando ignorar dados do caller.
- Preservar o único teste do poder entre os alvos selecionados e os estados
  `unaffected`, `not-nullified`, `nullified` e `randomized`.

## Invariantes e limites

- `selectedTargetIds` só pode referenciar IDs presentes em `targets` e não
  pode conter duplicatas.
- A lista de alvos da área continua não vazia e com IDs únicos.
- `not-selected` não rola resistência nem consome uma oposição; a ação e o
  teste compartilhado da operação permanecem os mesmos.
- Geometria, Dodge, formas, alcance, duração, persistência, replay e UI ficam
  fora desta fatia.

## Aceitação

1. `Selective` exige seleção explícita e `Area` continua obrigatório.
2. Seleção inválida falha antes da ação e do roller.
3. Alvos excluídos retornam `not-selected` sem oposição.
4. Alvos selecionados compartilham um único teste do poder.
5. Sem `Selective`, ausência de seleção mantém compatibilidade e seleção
   parcial é rejeitada.
6. Testes focados, regressão, typecheck, lint, build, Prettier e diff check
   passam antes da publicação.
