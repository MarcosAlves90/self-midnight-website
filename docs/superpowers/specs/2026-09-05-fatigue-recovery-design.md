# Especificação — Recuperação explícita de fadiga

## Objetivo

Adicionar uma operação pura para remover condições `Fatigued` e `Exhausted`
quando o chamador comprovar pelo menos uma hora de descanso em ambiente
confortável.

## Fonte normativa

O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, p. 17, informa que `Fatigued` se recupera após uma hora de descanso.
No Cap. 1, p. 18, informa que `Exhausted` se recupera após uma hora de
descanso em ambiente confortável.

## Evidência no código

- `ConditionInstance` já persiste condições, e o movimento/check já projetam
  os efeitos de fadiga.
- `recoverSessionState` remove apenas condições marcadas `until-recovery` e
  não representa descanso nem condições de fadiga.
- `SessionState` não possui relógio de jogo; usar tempo de parede criaria
  comportamento não determinístico.

## Decisão

1. Expor `recoverSessionFatigue(state, request)` como transformação pura.
2. Exigir `participantId`, `hours` finito não negativo e `comfortable` booleano.
3. Recuperar `fatigado`/`fatigued` e `exausto`/`exhausted` somente quando
   `hours >= 1` e `comfortable === true`.
4. Remover todas as instâncias elegíveis do participante, preservando ordem e
   dados das demais condições e participantes.
5. Não alterar `ParticipantSessionState.fatigue`: esse contador é usado pelo
   ledger de esforço extra e sua relação com condições exige decisão própria.
6. Não emitir eventos nem inventar relógio; persistência/replay do descanso
   continuam uma camada posterior.

## Fora de escopo

- recuperação parcial por fração de hora;
- estabilização, cura, morte ou recuperação de outras condições;
- transição entre `Exhausted` e `Fatigued`;
- relógio, turnos, ambiente derivado, UI, histórico e replay;
- interpretação de `components`, `label` ou condições variantes.

## Critérios de aceite

- Cada alias confirmado de `Fatigued` e `Exhausted` é removido após uma hora
  confortável.
- Menos de uma hora ou ambiente desconfortável não remove nada.
- Condições não relacionadas, outros participantes e o contador `fatigue`
  permanecem iguais.
- Inputs inválidos falham antes de qualquer transformação.
- A operação é idempotente e não muta o estado recebido.
- Suíte focada, regressão, typecheck, lint, build, Prettier direcionado e
  diff check passam.
