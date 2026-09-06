# Design — Propagação explícita da política de recuperação de Weaken

## Contexto

O ledger de sessão já aceita `WeakenedTrait.recoveryPolicy`, mas os produtores
de `Weaken` ainda não carregam esse marcador até o evento
`apply-weakened-trait`. A política manual, portanto, só funciona quando um
evento é montado diretamente.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
pp. 186–187, é a fonte primária desta fatia: `Toughness` enfraquecida de objeto
inanimado precisa de reparo; a recuperação de outros traits de objetos fica a
critério do mestre e dos descritores.

## Evidência no código

- `PowerAttackWithWeakenRequest` cria a entrada single e é reutilizado por
  Homing e Secondary.
- `SimultaneousPowerAttackWithWeakenRequest` cria várias entradas para um
  mesmo alvo.
- Split e Multiattack criam requests internos por alvo a partir de seus
  targets.
- Progressive e Concentration atualizam entradas existentes; o spread do
  ledger deve preservar a política já armazenada.

## Decisão

1. Adicionar `recoveryPolicy?: WeakenedTraitRecoveryPolicy` ao request single
   e simultaneous.
2. Adicionar o mesmo campo a cada target de Split e Multiattack, pois esses
   caminhos podem ter alvos com políticas distintas.
3. Encaminhar o campo para a entrada criada e para Secondary/Homing quando
   esses efeitos forem derivados do request original.
4. Em Simultaneous, a política opcional vale para todas as entradas selecionadas
   naquela chamada; um mapa por trait não entra nesta fatia.
5. Validar que o campo seja próprio quando presente e aceite somente
   `automatic` ou `manual`. Ausência não escreve o campo e preserva o legado.
6. Não inferir a política por `ParticipantSessionState.kind`, ID, label,
   descritor ou catálogo inexistente.

## Invariantes

- Uma entrada manual continua manual em Progressive/Concentration por meio do
  estado já armazenado.
- Uma entrada automática continua automática quando nenhuma política é enviada.
- Split/Multiattack transportam a política do target correspondente, sem
  aplicar a política de um alvo aos demais.
- A ordem, o orçamento, os IDs e a composição dos eventos não mudam.

## TDD

- RED: testes de produção devem falhar porque os campos são descartados.
- GREEN: validar/encaminhar os campos e preservar as continuações.
- Regressão: foco nos quatro produtores, depois suíte completa e gates de
  typecheck, lint, build, Prettier e diff check.

## Fora de escopo

Reparo explícito, persistência/replay histórico, auditoria, UI, catálogo de
traits de objetos e política por trait dentro de uma única chamada simultaneous.
