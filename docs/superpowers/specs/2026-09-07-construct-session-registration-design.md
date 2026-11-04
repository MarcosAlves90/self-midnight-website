# Design: registro de Construct na sessão

## Problema

O módulo `constructs` já projeta o par ausente para `AbilityId`, mas cada
caller ainda teria que montar manualmente um evento `register-participant`.
Esse ponto é fácil de esquecer e deixaria uma ficha Construct sem as falhas
automáticas e projeções que `session-state` já oferece.

## Fonte normativa

O PDF inglês _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 7,
pp. 231–232, define Construct como personagem completo e explicita os pares de
habilidades ausentes e suas consequências estruturais. A forma do evento e a
separação entre projection e state são decisões do produto.

## Decisão

Adicionar `createConstructParticipantRegistrationEvent` em `constructs`.
Recebe `participantId`, um perfil (validado na fronteira) e opcionalmente o
snapshot de habilidades base. Retorna um `SessionEvent` do tipo
`register-participant` com:

- `kind: "character"`;
- `absentAbilities` derivado por `getConstructAbilitySemantics`;
- `baseAbilityRanks` preservado quando fornecido.

O helper não chama `applySessionEvent`, não persiste perfil nem injeta
owner/GM. O `session-state` continua dono da mutação, replay e validação de
identidade do participante.

## Fora de escopo

- persistir `constructProfile` dentro do participante de sessão;
- criar owner, GM, comando, autonomia, iniciativa ou entidade filha;
- aplicar imunidade, movimento, ação física, dano ou reparo;
- Firebase, UI ou migração de participantes existentes.

## Invariantes

1. Perfil `intellect-presence` produz somente `INT/PRE`.
2. Perfil `strength-agility` produz somente `FOR/AGI`.
3. Perfil inválido não produz evento.
4. O snapshot de habilidades é apenas transportado; o helper não o altera.
5. O evento retornado é seguro para `applySessionEvent` e para o journal já
   existente.

## Validação

- RED: factory inexistente e casos dos dois modos.
- GREEN: evento, integração com `applySessionEvent`, snapshot e perfil inválido.
- Regressão: constructs, session-state, resoluções de checks/defesas e suíte.
