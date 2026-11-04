# Design: clamp agregado de Weaken após Debilitated

## Contexto

O snapshot de ranks-base permite saber quando a soma das perdas de `Weaken`
coloca uma habilidade abaixo de –5. O ledger, porém, ainda deixa cada produtor
calcular uma nova perda apenas contra o `WeakenedTrait` daquele efeito. Isso
permite que um novo uso atravesse novamente uma habilidade já `Debilitated`, ou
que caminhos diferentes (`Progressive`, `Simultaneous` e manutenção de
`Concentration`) tenham comportamentos divergentes.

## Fonte normativa

O _Mutants & Masterminds Deluxe Hero’s Handbook_ em inglês define em Cap. 6,
p. 186, que habilidades abaixo de –5 ficam `Debilitated`, que não podem ser
enfraquecidas além desse ponto e que usos posteriores de `Weaken` não têm efeito
até a habilidade recuperar ao menos rank –5. As consequências por habilidade
estão em Cap. 3, p. 109.

O texto não transforma a primeira aplicação que cruza –5 em uma aplicação
especial de exatamente –6. Portanto, esta fatia preserva a perda normal da
primeira aplicação e bloqueia somente usos posteriores enquanto o rank efetivo
agregado permanecer abaixo de –5.

## Decisão

Adicionar um único guard de domínio em `session-state`:

`clampSessionWeakenLoss(session, participantId, traitId, loss)`.

O guard:

1. mantém `loss` inalterado para traits não reconhecidos como habilidades;
2. mantém `loss` inalterado quando a sessão legada não possui snapshot e não há
   condição explícita de debilitação;
3. retorna zero quando o participante já possui a habilidade `Debilitated`,
   seja por projeção do snapshot, seja por condição explícita;
4. não altera o estado nem cria eventos.

Todos os produtores aplicam o guard depois de calcular a perda normal e antes
de criar `apply-weakened-trait`. Loops que processam mais de uma habilidade
recalculam contra o estado evoluído, evitando que uma mesma chamada contorne o
limite agregado.

## Escopo

- produtor single e seus reusos por `Homing`, `Secondary`, `Split` e
  `Multiattack`;
- produtor `Progressive` single;
- produtores `Simultaneous` e `Progressive Simultaneous`;
- manutenção de `Concentration`;
- aliases canônicos de habilidade já aceitos pelo ledger;
- regressões para snapshot ausente, limite –5 e estado abaixo de –5.

## Fora de escopo

- alterar a semântica de recuperação de Weaken;
- criar/remover automaticamente condições `Debilitated`;
- limitar traits que não são habilidades;
- resolver a limitação conhecida de múltiplos ataques iguais dentro de uma
  única ação `Multiattack`;
- alterar `CharacterDocument`, persistência ou o formato de eventos históricos.

## Invariantes

- nenhum `Weaken` novo reduz uma habilidade que já está abaixo de –5;
- rank efetivo exatamente –5 ainda permite a próxima aplicação;
- sessões sem snapshot continuam compatíveis com o comportamento anterior;
- o primeiro uso que cruza –5 continua registrando a perda calculada pela
  margem do salvamento e pelo rank do efeito;
- os resultados dos produtores (`lostPoints`, `status`, eventos e sessão)
  permanecem coerentes quando a perda é bloqueada.

## Critérios de aceite

- [ ] guard puro coberto por testes unitários;
- [ ] todos os caminhos de produção identificados usam o mesmo guard;
- [ ] pelo menos um teste de integração comprova o bloqueio no produtor single
      e em cada família com loop/manutenção;
- [ ] aliases localizados e acrônimos somam para o mesmo rank efetivo;
- [ ] suíte, typecheck, lint, Prettier, build e `git diff --check` passam;
- [ ] Obsidian registra regra, evidência de código, decisão e limitações.
