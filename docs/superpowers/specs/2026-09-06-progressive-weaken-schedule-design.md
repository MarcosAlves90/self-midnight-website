# Agenda persistente de Progressive Weaken

## Status

Proposta para implementação nesta fatia.

## Autoridade da regra

A fonte normativa é o PDF em inglês fornecido pelo usuário, _Mutants &
Masterminds Deluxe Hero's Handbook_, Cap. 6, p. 186. `Progressive Weaken`
reduz o traço afetado ao fim de cada turno; uma falha enfraquece novamente e
um sucesso encerra o efeito. O livro também informa a recuperação normal de
um ponto por turno para Weaken, enquanto o efeito Progressivo permanece ativo.

## Evidência no código

`executeProgressivePowerWeaken` já resolve a resistência, a perda acumulada e
o encerramento, mas `advanceEncounterTurn` só recebe
`progressiveWeakenSaves` agrupado por participante. O ataque publica o traço
Progressivo, porém não publica o instante da aplicação nem agenda a próxima
manutenção.

## Contrato

- `ProgressivePowerWeakenSchedule` registra a identidade lógica, a ocorrência,
  o turno da aplicação e o turno devido do alvo.
- O primeiro vencimento é o próximo fim de turno do alvo: pode ser na rodada
  atual se o alvo ainda não agiu ou na rodada seguinte se já agiu.
- A fila é opcional no `EncounterState` e usa eventos puros de substituir,
  enfileirar e consumir.
- Uma mesma ocorrência é idempotente; aplicações em turnos diferentes
  coexistem.
- Um hit unitário com `Progressiva` que efetivamente reduz o traço publica a
  agenda.
- A agenda persistida é consumida no fim do turno do alvo; status `ended`
  remove a agenda, enquanto `progressed` e `capped` re-agendam o próximo fim
  de turno enquanto a marca `progressive` continuar ativa.
- `progressiveWeakenSaves` continua disponível como integração explícita e não
  passa a gerar agendas implicitamente.

## Não objetivos

- Não alterar o executor puro, a recuperação normal ou a regra de
  `Simultaneous`.
- Não habilitar Progressive em Multiattack ou Split.
- Não adicionar persistência remota, UI, replay ou autorização.

## Critérios de aceitação

- Um uso em `1:bob` contra alvo `alice` que ainda não agiu agenda `1:alice`;
  se `alice` já agiu, agenda `2:alice`.
- O avanço consome a agenda ao terminar o turno exato do alvo, sem ação
  adicional.
- Falha re-agenda o próximo fim de turno; sucesso não re-agenda.
- Ocorrências da mesma fonte em turnos diferentes permanecem independentes e
  retries idênticos são idempotentes.
- Encontros sem a propriedade nova continuam válidos.
- Testes focados, suíte completa, typecheck, lint, formatação, build e
  `git diff --check` passam.
