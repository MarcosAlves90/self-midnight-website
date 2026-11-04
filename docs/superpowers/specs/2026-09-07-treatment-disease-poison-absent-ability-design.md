# Design: falha automática de Absent Ability no Treatment de doença/veneno

## Fonte e regra

O PDF inglês de _Mutants & Masterminds Deluxe Hero's Handbook_ define
Treatment como uma perícia baseada em Intellect, treinada, de manipulação e
que requer ferramentas. Para tratar doença ou veneno, cada salvamento do
alvo recebe um check de Treatment: um grau de sucesso concede `+2` e três ou
mais graus concedem `+5` como bônus circunstancial (Cap. 4, p. 129). O mesmo
trecho permite auto-Tratamento para doença/veneno com penalidade de `-5`.

O Cap. 3, p. 109, determina que um ser sem uma habilidade falha
automaticamente qualquer check que a requeira. Portanto, um actor com
`Intellect` explicitamente ausente não pode rolar Treatment nem aplicar o
bônus de doença/veneno.

## Problema observado

`executeTreatmentDiseasePoison` já valida participantes e calcula a
penalidade de auto-Tratamento, mas ainda chama o resolver legado sem
`session`/`participantId`. Isso permite que `INT` ausente role um d20 e
grave um modificador temporário.

## Decisão de boundary

- Usar `resolveCharacterSkillCheckOutcome` no caller.
- Encaminhar `session` e `request.actorId` para o preflight de Absent Ability.
- Expor `CharacterSkillCheckOutcome` no campo `resolution` do resultado.
- Tratar `automatic-failure` como falha sem bônus, evento ou mutação.
- Preservar a resolução legada para actores elegíveis, incluindo a penalidade
  explícita de auto-Tratamento, a CD fornecida e o cálculo `+2`/`+5`.

## Invariantes

1. `INT` ausente falha antes do roller e não grava modificador.
2. Falha automática e falha rolada retornam `bonus: 0` e `events: []`.
3. Actor elegível com um grau mantém `+2`; com três ou mais mantém `+5`.
4. Auto-Tratamento elegível continua carregando exatamente um modificador
   `-5` além dos modificadores da request.
5. A sessão, a request e os arrays de entrada permanecem imutáveis.
6. Rank baixo, `Debilitated` ou ausência de habilidade diferente de `INT`
   não são convertidos em ausência de Intellect.

## Fora de escopo

- Aplicação/progressão de doenças ou venenos e imunidades.
- Diagnóstico, cuidado prolongado, Reviver e estabilização de Moribundo.
- Alteração do resolver matemático, da política de consumo do modificador,
  UI, journal, Firebase ou persistência.
- Fichas completas de exemplo; a cobertura usa apenas uma fixture mínima para
  provar o contrato de regra.

## Critérios de aceitação

- O novo teste de `INT` ausente retorna `automatic-failure`, `bonus: 0`, não
  chama o roller, não emite evento e preserva a sessão.
- Os testes existentes de `+2`, `+5`, falha, auto-Tratamento e descritores
  continuam verdes com a nova união de outcomes.
- Foco, regressão relacionada, suíte completa, typecheck, lint, build,
  Prettier e diff check passam.
