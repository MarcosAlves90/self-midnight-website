# Design: aliases de recuperação por ponto heroico

**Data:** 2026-09-05  
**Status:** aprovado para implementação  
**Fonte normativa:** _Mutants & Masterminds Deluxe Hero’s Handbook_, PDF em inglês, Cap. 1, p. 20.

## Problema

O motor já implementa `Recover`, mas `executeHeroPointRecovery` reconhece
somente `tonto`, `fatigado`, `atordoado` e `exausto`. O catálogo de condições do
runtime também suporta os aliases ingleses, então uma ficha serializada em
inglês pode ser usada em combate, mas falha ao tentar recuperar a mesma
condição com ponto heroico. O downgrade de `exhausted` também não é aplicado.

## Regra e contrato

O livro permite gastar um ponto heroico para remover imediatamente `Dazed`,
`Fatigued` ou `Stunned`, sem ação, e converter `Exhausted` em `Fatigued`.

Para esta fatia, o conjunto exato de IDs recuperáveis será:

| Resultado                 | IDs aceitos                                                      |
| ------------------------- | ---------------------------------------------------------------- |
| Remoção                   | `tonto`, `dazed`, `fatigado`, `fatigued`, `atordoado`, `stunned` |
| Downgrade para `fatigado` | `exausto`, `exhausted`                                           |

`abatido` e `staggered` não entram no conjunto direto: no runtime atual eles
representam a condição composta `Staggered`, não um registro isolado de
`Dazed`. Isso evita remover silenciosamente o componente errado.

## Decisão

- ampliar os catálogos locais da operação com os aliases normativos;
- manter a saída do downgrade canônica em `fatigado`/`Fatigado`;
- preservar o payload da instância e a imutabilidade já contratada;
- manter `record-fatigue`, a pendência de Esforço Extra, o ledger numérico,
  UI e a janela temporal do ponto heroico fora desta mudança.

## Critérios de aceite

- cada ID direto em português e inglês é removido e consome exatamente um
  ponto;
- cada alias de `Exhausted` vira `fatigado`, preservando o `id` e metadados;
- `staggered`/`abatido` continuam rejeitados;
- saldo vazio, instância ausente e estado de entrada continuam sem mutação;
- testes focados, regressão, typecheck, lint, build, Prettier e diff check
  passam.

## Riscos e limites

Esta fatia não resolve a janela de decisão anterior à aplicação automática da
fadiga pendente de Esforço Extra no avanço do turno. Essa integração exige um
contrato de evento distinto e será investigada separadamente.

## Links

- [[_Pesquisa - Hero Point Recovery Aliases]]
- [[_Pesquisa - Extra Effort Fatigue Progression]]
- [[_Pesquisa - Dazed Stunned Condition Catalogs]]
