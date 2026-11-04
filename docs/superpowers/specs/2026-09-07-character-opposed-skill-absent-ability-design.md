# Design — outcome de Absent Ability em opposed skill checks

## Objetivo

Evitar rolagens em opposed skill checks de personagem quando uma ou ambas as
habilidades requeridas estão explicitamente ausentes, preservando o resolver
legado quando ambos os lados são elegíveis.

## Autoridade normativa

- PDF inglês, Cap. 1, p. 13: em opposed checks o maior resultado vence.
- PDF inglês, Cap. 3, p. 109: uma habilidade ausente falha automaticamente
  qualquer check que a requeira.
- O caminho de teamwork não entra nesta fatia: Cap. 1, p. 16 soma graus dos
  ajudantes e a fonte não fornece grau para uma falha automática.

## Contrato

Adicionar `resolveOpposedCharacterSkillCheckOutcome(request, rollD20?)` e
`CharacterOpposedSkillCheckOutcome`:

- `resolved`: `{ kind: "resolved", result }`, delegando ao resolver atual;
- `automatic-failure`: `{ kind: "automatic-failure", request, failures,
winner, explanation }`.

Cada item de `failures` identifica o lado, participante, perícia, habilidade
canônica, `outcome: failure` e explicação. O caminho automático não possui
`ResolutionResult` nem d20. Com um lado ausente, o outro vence sem rolagem;
com ambos, `winner` é `none` para tornar a ausência de comparação numérica
explícita.

## Invariantes e limites

- `resolveOpposedCharacterSkillCheck` não muda de assinatura ou comportamento.
- Sem ausência, o roller e o tie-break legado continuam sendo usados.
- O preflight não infere ausência por rank ou condição.
- Teamwork, mastery, salvamentos, ataques, UI e Firebase ficam fora desta
  fatia; mastery já possui caller próprio.

## Critérios de aceitação

1. Primeiro ausente retorna falha automática e vitória do segundo sem chamar
   o roller.
2. Segundo ausente retorna falha automática e vitória do primeiro sem chamar
   o roller.
3. Ambos ausentes retornam as duas falhas e `winner: none`, sem d20.
4. Nenhuma ausência delega ao resolver legado, inclusive tie-break.
5. Request e sessão não são mutados e o wrapper chega pelo barrel público.
