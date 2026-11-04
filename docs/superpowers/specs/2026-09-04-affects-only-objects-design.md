# Design Spec — Affects Only Objects

## Contexto

O livro já tinha `Affects Objects` no catálogo e o motor exigia esse extra
para Healing e Weaken contra participantes registrados como objetos. Faltava
representar a variação que funciona somente em objetos.

## Fonte normativa

O PDF primário em inglês, *Mutants & Masterminds Deluxe Hero's Handbook*,
Capítulo 6, p. 186, menciona `+0 for Affects Only Objects` na descrição de
`Weaken`. A seção de modificadores, p. 258, explica que efeitos como Heal e
Weaken podem afetar objetos sem afetar criaturas vivas, com modificador líquido
de `+0`.

## Decisão

Adicionar `afeta-apenas-objetos` ao catálogo de extras específicos de `cura` e
`enfraquecer`, com custo por graduação `0`. A guarda compartilhada de alvo
passa a tratar esse modificador como autorização para objetos e rejeitar
participantes `character` antes de ação, roller ou mutação.

O tipo do participante continua explícito; nenhum ID, label, descritor ou texto
é interpretado como objeto. A combinação redundante de `afeta-objetos` com
`afeta-apenas-objetos` não recebe uma regra nova de normalização nesta fatia.

## Fora de escopo

- objetos não registrados e inferência de tipo;
- validação de quais traços um objeto possui;
- modelo de Toughness/dano, geometria, UI, histórico, persistência e replay;
- normalização automática de combinações redundantes de modificadores.

## Critérios de aceite

- catálogo oferece o modificador para Cura e Weaken com custo `0`;
- objeto pode ser alvo com `afeta-apenas-objetos`;
- personagem é rejeitado antes de rolar com esse modificador;
- `afeta-objetos` existente e estados legados permanecem compatíveis.

## Evidência TDD

- RED: 5 falhas, cobrindo catálogo, Cura em objeto, Cura em personagem,
  Weaken em objeto e Weaken em personagem.
- GREEN: 36 testes focados passaram.
- Gates completos serão registrados após a validação final.
