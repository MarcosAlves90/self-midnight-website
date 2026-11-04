# Design: command autorizado de quebra de lock Homing

## Contexto

O motor já valida a observação de quebra de lock contra uma allowlist e possui
um evento serializável no `EncounterState`. O adapter, porém, precisava
repetir a construção do evento ou aplicar diretamente o estado, dificultando
registrar a mesma decisão no journal.

## Fonte normativa

O PDF inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
p. 193, determina que ocultação efetiva contra o sentido acurado, Countering
antes do acerto ou atingir alvo diferente encerra as chances de Homing. Esses
fatos continuam sendo informados pelo caller; autorização e journal são
infraestrutura do produto.

## Decisão

- Criar `createAuthorizedHomingLockBreakEvent`, que valida a observação e a
  autorização e retorna um `EncounterEvent` puro.
- `applyAuthorizedHomingLockBreak` usa esse command para aplicar exatamente o
  mesmo evento ao reducer.
- Clonar a observação no retorno para que mutações posteriores do caller não
  alterem o evento que será persistido.
- Manter compatibilidade com journals/eventos existentes e com a API que
  retorna `{ state, changed }`.

## Fora do escopo

- Verificar token bruto, consultar Firebase ou definir roles reais.
- Inferir linha de visão, sentido acurado, ocultação, Countered ou alvo.
- Gerar `eventId`, revisão ou timestamp; isso continua pertencendo ao journal.
- Alterar schedules, budget, regras de Homing ou UI.

## Invariantes

1. Observação não autorizada nunca produz evento.
2. Evento produzido é aplicável pelo reducer e replayável pelo journal.
3. O evento retornado não compartilha referências mutáveis com a entrada.
4. A aplicação autorizada e a aplicação direta do evento produzem o mesmo
   estado.
