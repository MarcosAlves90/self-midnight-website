# Design Spec — Affects Objects em Weaken

## Contexto

O catálogo já descreve `afeta-objetos` para `enfraquecer`, e a sessão agora
distingue participantes `character` e `object`. O executor de `Weaken`, porém,
aceitava um objeto registrado como se fosse personagem.

## Fonte normativa

O PDF primário em inglês, *Mutants & Masterminds Deluxe Hero's Handbook*,
Capítulo 6, p. 186, define que `Affects Objects` faz `Weaken` funcionar em
objetos inanimados, mas apenas sobre traços que o objeto possui. A aplicação
normal custa +1 por graduação; a variação `Affects Only Objects` não faz parte
desta fatia.

## Decisão

Reutilizar a guarda central de alvo de objeto já usada por Cura. O executor
valida o tipo efetivo do alvo e exige `afeta-objetos` aplicado ao efeito
`enfraquecer` antes de executar ataque, rolagem de resistência, consumo de
ação ou alteração da sessão.

Participantes sem `kind` continuam sendo `character` para compatibilidade. A
validação de quais traços um objeto possui permanece fora desta fatia porque o
modelo atual não tem um inventário de traços de objeto; não será criada uma
inferência por ID, label ou descritor.

## Fora de escopo

- modelo automático de Toughness ou outros traços de objeto;
- validação de posse de `traitId` por objeto;
- geometria, alcance, UI, histórico, persistência ou replay;
- `Affects Only Objects`, `Broad`, `Precise` e outros extras de Weaken.

## Critérios de aceite

- objeto sem `afeta-objetos` é rejeitado antes de qualquer roller;
- objeto com o extra usa o ledger existente de `Weaken`;
- personagens e estados legados permanecem compatíveis;
- a guarda compartilhada não diverge entre Cura e Weaken.

## Evidência TDD

- RED reproduziu o bypass: um objeto sem o extra era aceito pelo executor.
- GREEN passou 8 testes focados de `executePowerAttackWithWeaken`.
- Gates completos serão registrados após a validação final.
