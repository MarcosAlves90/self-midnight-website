# Power Saving Throw Character Outcome

## Contexto

`executePowerSavingThrowWithSession` já recebe uma ficha opcional e adiciona o
modificador do salvamento, mas sempre delega a `executeSavingThrow`. Portanto,
uma Fortitude ou Vontade indisponível ainda pode gerar uma rolagem no boundary
de power.

## Fonte primária

- PDF inglês, Cap. 3, p. 109: habilidade ausente falha automaticamente qualquer
  check que a requeira.
- PDF inglês, Cap. 6, p. 149: Affliction transforma um, dois ou três graus de
  falha em estágios diferentes; o texto não atribui um grau numérico ao caso
  de falha automática por habilidade ausente.

## Contrato

Adicionar `executePowerSavingThrowWithSessionOutcome` como boundary paralelo ao
executor legado.

- Sem `targetCharacter`, retorna `{ kind: "resolved", use }` delegando o fluxo
  existente.
- Com `targetCharacter` elegível, mantém exatamente uma rolagem e retorna o
  mesmo uso legado encapsulado em `{ kind: "resolved" }`.
- Com `Fortitude`/`Will` indisponível, consome a ação autorizada, consome os
  modificadores temporários do check e retorna `{ kind: "automatic-failure" }`.
- O ramo automático inclui power, efeito, request de salvamento materializada,
  habilidades ausentes, encounter/action, sessão e eventos; não inclui
  `SavingThrowResolution`, d20, grau ou consequência aplicada.
- Resistência/Toughness continua elegível com Vigor ausente.
- A função existente e todos os consumidores legados continuam inalterados;
  a migração de Affliction/Damage/Weaken para a união é uma fatia posterior.

## Invariantes

1. Validações de efeito, ação e reação continuam ocorrendo antes da ação ser
   consumida.
2. O roller nunca é chamado no ramo automático.
3. A ação ainda é consumida quando o salvamento falha automaticamente.
4. Modificadores temporários são consumidos uma vez no ramo automático.
5. A consequência não é inferida porque a fonte não define grau automático.

## Critérios de aceitação

- Fortitude com VIG ausente retorna falha automática, consome ação e não rola.
- Will com ausência mental retorna falha automática sem `ResolutionResult`.
- Resistência com VIG ausente resolve normalmente.
- Caminho elegível e request sem ficha preservam o executor legado.
- Barrel de `power-uses` exporta função e tipos.
