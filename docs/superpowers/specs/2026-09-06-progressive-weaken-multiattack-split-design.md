# Progressive Weaken em Multiattack e Split

## Objetivo

Permitir que os wrappers de `Weaken` com `Multiattack` e `Split` produzam a
manutenção de `Progressive` depois de cada acerto que realmente enfraqueceu o
alvo. A manutenção deve ser representada pelo ledger de agendas já existente,
sem criar uma ação ou uma rolagem no momento do ataque inicial.

## Evidência normativa

- O PDF primário em inglês descreve `Progressive` no Capítulo 6, p. 186:
  depois de um primeiro fracasso, o alvo faz um novo salvamento no fim de cada
  turno para evitar enfraquecimento adicional; um sucesso encerra o efeito.
- O mesmo capítulo descreve `Simultaneous` na p. 187: múltiplas
  características de um mesmo alvo compartilham um único salvamento. Essa
  regra não transforma alvos distintos em uma única manutenção.
- `Multiattack` é descrito no Capítulo 6, p. 195: o efeito pode atingir vários
  alvos, com uma rolagem de ataque por alvo e resolução independente quando há
  mais de um alvo.
- `Split` é descrito no Capítulo 6, p. 196: o rank do efeito é distribuído entre
  os alvos; cada alvo recebe um ataque separado e o efeito opera no rank
  reduzido atribuído a ele.

Essas páginas autorizam a composição, mas não autorizam combinar automaticamente
`Concentration`, `Homing`, `Reaction`, área ou persistência. Essas combinações
continuam fora desta fatia.

## Contrato de domínio

1. Um `Multiattack + Progressive Weaken` cria no máximo uma
   `ProgressivePowerWeakenSchedule` por alvo atingido e enfraquecido.
2. Um `Split + Progressive Weaken` aplica a mesma regra, mas cada request de
   manutenção usa um clone do poder com `rank` igual ao rank alocado para o
   alvo.
3. Misses, resistências e resultados `capped` não criam agenda.
4. A agenda usa o `targetId`, `traitId`, modificadores de resistência e flag de
   intangibilidade do alvo original.
5. A agenda inicializa no turno do atacante e vence no próximo turno daquele
   alvo, usando a mesma função de posicionamento do executor single-target.
6. A agenda por alvo aparece no resultado daquele alvo e também no array
   agregado `progressiveWeakenSchedules`; arrays/contratos existentes de
   `Secondary Effect` permanecem inalterados.
7. A validação continua rejeitando `Concentration` nos wrappers compostos, pois
   seu contrato de manutenção ainda não foi definido para esses fluxos.

## Arquitetura e fluxo

O cálculo de turno será centralizado em `progressive-weaken-schedule.ts`. O
executor single-target, `Multiattack` e `Split` usarão a mesma fábrica orientada
ao `EncounterState`, evitando que cada wrapper replique a regra de iniciativa.
Os wrappers continuam responsáveis por decidir se uma resolução é elegível;
`ProgressivePowerWeakenSchedule` continua responsável por validar identidade,
turnos e deduplicação.

Fluxo por alvo:

```text
ataque composto
  -> hit?
  -> resolve Weaken com contexto do alvo
  -> status weakened + trait.progressive?
  -> cria agenda específica do alvo
  -> expõe no resultado e no array agregado
```

## Não objetivos

- Executar a manutenção dentro do ataque inicial.
- Compartilhar um salvamento entre alvos diferentes.
- Criar agenda para misses, resistência ou cap.
- Alterar `Concentration`, `Homing`, `Reaction`, geometria, persistência,
  replay ou UI.

## Verificação

- Testes de `Multiattack` cobrirão dois alvos enfraquecidos e agenda por alvo.
- Testes de `Split` cobrirão dois ranks reduzidos e preservação do rank em cada
  request de manutenção.
- Testes existentes de miss, resistência, `Secondary Effect` e rejeição de
  `Concentration` continuarão passando.
- A suíte completa, TypeScript, ESLint, Prettier, build Next e `git diff --check`
  serão executados antes da publicação.

## Incertezas preservadas

O PDF não define neste recorte um scheduler externo, persistência de eventos de
manutenção ou interface para resolver agendas. Esta fatia só produz e expõe a
agenda no modelo de domínio já usado pelo avanço de turno.

## Tags e relações

`#mm` `#progressive` `#multiattack` `#split` `#weaken` `#tdd` `#sdd`

Relaciona-se a [[_Pesquisa - Progressive Weaken]], [[_Pesquisa - Progressive
Simultaneous Weaken]], [[_Pesquisa - Multiattack Weaken]], [[_Pesquisa - Split
Weaken]] e [[10 Backlog Priorizado - Plataforma M&M]].
