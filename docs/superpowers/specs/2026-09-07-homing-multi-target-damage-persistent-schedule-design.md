# Design: fila persistente de Homing + Dano multi-alvo

## Evidência primária

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_ define no
Capítulo 6, p. 193, que Homing dá uma nova checagem no início do próximo turno
como ação livre, uma por rodada, sem impedir outras ações. Na p. 195,
Multiattack exige uma checagem independente por alvo e um miss não impede as
demais tentativas. A fila do motor é uma composição dessas regras, não uma
regra nova do livro.

## Gap observado

`PowerHomingMultiTargetDamageResistanceRequest` já preserva todas as parcelas
pendentes, o orçamento e `nextTurnKey`, e o scheduler transitório recebe o
`targetId` selecionado. A troca de turno ainda perde esse envelope se o
chamador não repassar `options.homingMultiTargetDamageResistances`.

Guardar apenas a request agregada seria insuficiente: depois de um hit, o
executor pode remover um alvo e manter outros pendentes. O estado precisa
registrar qual parcela foi escolhida para a próxima tentativa.

## Decisão

Adicionar `HomingMultiTargetDamageSchedule` com `id`, `occurrenceId`,
`request`, `targetId` e `dueTurnKey`, mais uma fila `pending` no
`EncounterState`. O reducer terá replace/enqueue/consume e o journal existente
continuará sendo a fronteira de serialização/replay.

Na virada:

1. hidratar opções legadas somente quando o estado ainda não possuir a fila;
2. consumir exatamente o turno ativo;
3. executar o Dano no alvo selecionado como ação livre;
4. re-enfileirar o mesmo `targetId` somente se `result.homing` ainda contiver
   esse alvo; um hit que o remove não cria uma ocorrência falsa;
5. preservar `damageRank`, resistência, Impervious e consequências no executor
   existente.

O identificador padrão inclui poder, efeito, ator e alvo. Um `id` explícito
permite duas ocorrências do mesmo alvo quando a integração realmente precisar.

## Fora do escopo

- Persistir Aflição ou Enfraquecer multi-alvo nesta fatia.
- Escolher automaticamente qual outro alvo pendente deve ser atacado depois de
  um hit; essa decisão continua pertencendo ao chamador.
- Inferir sentidos, ocultação, Countered, troca de alvo ou geometria.

## Invariantes

- `targetId` deve existir em `request.uses` e nos participantes do encontro;
- `dueTurnKey` deve coincidir com `request.nextTurnKey`;
- a request especializada continua validada pelo executor de Dano;
- uma ocorrência é consumida uma única vez no turno devido;
- requeue mantém o mesmo id e o alvo só permanece se ainda estiver pendente;
- aplicar eventos não muta a request nem o estado recebido.

## Verificação

TDD cobrirá contrato da fila, reducer, replay, consumo, requeue após miss,
remoção após hit e compatibilidade com o scheduler transitório.
