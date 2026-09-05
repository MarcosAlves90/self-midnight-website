# Especificação — Progressão de fadiga do Esforço Extra

## Objetivo

Fazer o custo de Esforço Extra produzir as condições de sessão previstas pelo
livro no momento em que a fadiga pendente é aplicada, preservando o ledger
numérico e a fronteira explícita de avanço de turno já existentes.

## Fonte normativa

O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, pp. 19–20, determina que, no início do turno imediatamente posterior
ao uso de Esforço Extra, o herói se torna `Fatigued`; um herói `Fatigued` que
usa Esforço Extra se torna `Exhausted`, e um herói `Exhausted` se torna
`Incapacitated`. A seção também limita Esforço Extra a uma utilização por
turno.

## Evidência no código

- `use-extra-effort` já valida o turno e acumula `pendingFatigue`.
- `advanceEncounterTurn` aplica essa pendência no início da vez do participante
  por meio do evento `apply-extra-effort-fatigue`.
- O handler atual apenas soma `pendingFatigue` ao campo numérico `fatigue` e o
  zera; nenhuma condição é aplicada ou promovida.
- O domínio já centraliza predicados para `Fatigued`, `Exhausted` e condições
  incapacitantes.

## Decisão

1. Manter `pendingFatigue` como a autorização explícita de aplicação no turno
   seguinte e conservar o incremento numérico existente.
2. Para cada unidade pendente, projetar a maior condição de fadiga atual:
   `normal → Fatigued → Exhausted → Incapacitated`.
3. Substituir somente as instâncias de `Fatigued`/`Exhausted` pelo próximo
   estado canônico, preservando condições não relacionadas e sua ordem relativa.
4. Se já houver condição incapacitante, manter a condição existente e não
   adicionar outra; a guarda de ações continua sendo responsabilidade do
   preflight existente.
5. Gerar condições canônicas com origem `extra-effort` e IDs determinísticos
   únicos no estado atual. Não usar timestamp, aleatoriedade ou relógio.
6. Manter `record-fatigue` numérico-only: ele pode representar outras fontes
   de fadiga até que um contrato próprio seja decidido.

## Fora de escopo

- gasto de ponto heroico para remover a fadiga;
- sincronização do ledger numérico com condições originadas por poderes;
- origem/histórico persistente dos IDs além do estado atual;
- autorização adicional de Esforço Extra, UI, replay ou relógio de cena;
- alterar a semântica de `use-extra-effort` ou de outros benefícios.

## Critérios de aceite

- pendência normal produz `fatigado`; a sequência seguinte produz `exausto` e
  depois `incapacitado`;
- múltiplas pendências são processadas em ordem, sem ultrapassar
  `Incapacitated`;
- o número `fatigue` continua acumulando e `pendingFatigue` é zerado uma vez;
- aliases existentes, condições não relacionadas, imutabilidade e IDs únicos
  são preservados;
- aplicação sem pendência continua sendo no-op idempotente;
- testes focados, regressão, typecheck, lint, build, Prettier e diff check
  passam.
