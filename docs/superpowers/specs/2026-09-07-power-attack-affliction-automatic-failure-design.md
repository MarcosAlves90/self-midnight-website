# Power Attack Affliction Automatic Failure — Design Spec

## Context

`executePowerAttackWithAffliction` já recebe `targetCharacter`, mas o pós-hit
sempre chama `resolveSavingThrow` após adicionar um modifier. A ficha com
Absent Ability, portanto, ainda faz uma rolagem de resistência depois de um
ataque acertar.

## Fonte normativa

- PDF inglês, Cap. 6, p. 149: Affliction é um ataque; a resistência é
  Fortitude ou Will e as condições dependem de um, dois ou três graus de falha.
- PDF inglês, Cap. 3, p. 109: a habilidade ausente causa falha automática em
  qualquer check que a requeira.
- PDF inglês, Cap. 6, pp. 149 e 246: miss não produz efeito; resistência só é
  tentada depois de um ataque bem-sucedido.

## Contrato proposto

Adicionar `executePowerAttackWithAfflictionOutcome` como API paralela:

- sem `targetCharacter` ou com ficha elegível, delega ao executor legado;
- rola o ataque uma única vez e preserva miss sem resistência;
- após hit com habilidade de resistência ausente, retorna
  `automatic-failure`, `resistance: null` e `application: null`;
- consome apenas os modificadores temporários da resistência no ramo automático;
- não chama o roller para resistência, não cria grau/condição e expõe
  `consequence: "not-applied"`;
- o executor antigo permanece inalterado.

## Invariantes

1. Ataque miss continua sem resistência e sem consumo de temporários do alvo.
2. Ataque hit + ficha ausente consome temporários uma vez e não aplica estágio.
3. Ataque hit + ficha elegível preserva resolução, graus, condições e schedules
   do caminho existente.
4. O ataque nunca é rolado novamente para descobrir a falha da resistência.
5. Request/power permanecem imutáveis.

## Fora de escopo

- migrar multiattack, split, homing ou efeitos Damage/Weaken;
- escolher grau/condição para falha automática;
- alterar o resolver legado ou a regra de miss/hit.

## Aceite

- TDD cobre hit automático, miss automático, hit elegível e export público;
- regressão de Affliction/ataque/consequências permanece verde;
- typecheck, lint, Prettier, build, suíte integral e diff check passam.
