# Design: recuperação de terceiro grau de Affliction com Absent Ability

## Fonte e regra

O PDF inglês descreve Affliction como uma condição progressiva resistida por
Fortitude ou Will. O terceiro grau não sai por um salvamento comum: exige um
minuto de recuperação ou ajuda externa, como Treatment ou Healing, contra
`CD 10 + rank` do efeito (Cap. 6, p. 149). A regra geral de Absent Ability
determina falha automática de qualquer check que requeira a habilidade ausente
(Cap. 3, p. 109). Como Treatment usa Intellect (Cap. 4, p. 129), um ajudante
sem `INT` não pode realizar essa recuperação por rolagem.

## Problema observado

`executeAfflictionThirdDegreeRecovery` já separa recuperação temporal de ajuda
externa e preserva a CD derivada do rank da Aflição, mas chama
`resolveCharacterSkillCheck` sem sessão/participante. Um ajudante com `INT`
ausente pode rolar um d20 e remover o terceiro grau.

## Decisão de boundary

- Usar `resolveCharacterSkillCheckOutcome` somente no ramo `treatment`.
- Encaminhar a sessão e `request.recovery.actorId` ao preflight.
- Expor `CharacterSkillCheckOutcome | null` no resultado; recuperação por
  tempo continua retornando `null`.
- Tratar `automatic-failure` como `maintained`, preservando a sessão e sem
  eventos; apenas um outcome resolvido com sucesso remove as condições.
- Manter a rota de Healing (`executePowerCureAfflictionRecovery`) separada,
  pois ela resolve o check do poder Cura, não uma perícia Treatment.

## Invariantes

1. Treatment com `INT` ausente não rola, não remove condições e não emite
   eventos.
2. Falha rolada continua mantendo o terceiro grau sem mutação.
3. Actor elegível preserva CD `10 + rank`, modificadores e remoção somente em
   sucesso.
4. Recuperação temporal de pelo menos um minuto continua sem resolução de
   Skill; tempo insuficiente continua mantendo a Aflição.
5. `Debilitated`, rank baixo ou ausência de habilidade diferente de `INT` não
   são tratados como Absent Ability de Intellect.

## Fora de escopo

- Alterar o tempo de recuperação, a fórmula de CD ou a semântica de Healing.
- Progressão/manutenção de Aflição, Concentration, Progressive ou imunidades.
- UI, journal, Firebase, persistência e autorização.
- Fichas completas de exemplo; o teste usa apenas uma sessão mínima com uma
  condição de terceiro grau.

## Critérios de aceitação

- O novo teste retorna `maintained` e `automatic-failure` para actor sem
  `INT`, não chama o roller, não emite evento e preserva a condição.
- Os testes de tempo, sucesso, falha e validações continuam verdes.
- Foco, regressão relacionada, suíte completa, typecheck, lint, build,
  Prettier e diff check passam.
