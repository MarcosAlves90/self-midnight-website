# Especificação: guarda de ação para Tonto

## Objetivo

Impedir que um participante com a condição `tonto` use uma ação de movimento
ou ação completa através dos executores básicos de ataque e salvamento.

## Evidência normativa

O livro em inglês de Mutants & Masterminds Deluxe Hero's Handbook define
`Dazed` como limitado a ações livres e a uma única ação padrão por turno; essa
ação padrão pode ser usada para se mover (Cap. 1, p. 17).

## Contratos e invariantes

- A condição `tonto` é a representação local de `Dazed`.
- Com contexto de `SessionState`, `consumeEncounterAction` rejeita `move` e
  `full` para o participante tonto.
- Ações `standard` e `free` continuam permitidas neste primeiro corte.
- `executeAttack` e `executeSavingThrow` encaminham o contexto de sessão de
  forma opcional; chamadas existentes sem sessão permanecem compatíveis.
- O guard é avaliado antes de consumir o orçamento ou alterar o encontro.
- A função de leitura retorna estado normal para participante sem `tonto` ou
  ausente, sem criar mutação implícita.

## Fora de escopo

- `Atordoado` e suas restrições totais.
- Conversão de ação, concessão de ação e wrappers de poderes.
- Reações, controle de ações e integração de UI.

## Critérios de aceite

1. Ataque com sessão e ação de movimento falha para participante tonto.
2. Salvamento com sessão e ação completa falha para participante tonto.
3. Ação padrão continua consumível e ação livre continua permitida.
4. Sem sessão, os executores mantêm o comportamento legado.
5. Falhas de guarda não alteram o orçamento do encontro.
