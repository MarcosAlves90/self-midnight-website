# Homing + Split + Weaken

## Objetivo

Permitir retries de Homing para misses de `Split + Enfraquecer`, reaplicando a
resistência e a perda de traço no rank efetivo de cada parcela. A composição
deve manter o rank integral do poder para a checagem de ataque quando isso já
é o contrato do executor, mas nunca voltar ao rank integral na resistência ou
nas consequências da parcela.

## Autoridade normativa

- PDF inglês de Mutants & Masterminds Deluxe Hero's Handbook, Cap. 6, p. 186:
  Enfraquecer faz um ataque e uma resistência de Fortitude ou Will; a perda é
  limitada ao rank efetivo do efeito.
- Mesmo PDF, p. 193: Homing concede novas checagens no começo dos turnos
  seguintes com ação livre, uma checagem por rodada, e perde o lock ao falhar
  por ocultação, ser Countered ou atingir outro alvo.
- Mesmo PDF, p. 196: Split divide o efeito entre vários alvos, usando uma
  parcela menor para cada alvo.

O livro define as regras separadamente. A fila agregada e a seleção explícita
de um alvo por turno são uma inferência de produto; o rank por entrada é a
ponte necessária para não apagar a regra de Split.

## Evidência no código antes da fatia

- `executePowerSplitWithWeaken` já resolvia a parcela no rank reduzido para o
  ataque inicial e agendas de Secondary/Progressive.
- `executePowerAttackWithWeaken` já possuía retry unitário de Homing, mas
  sempre derivava a resistência do rank integral do poder.
- `executePowerSplitAttack` já publicava uma fila base de Homing com
  `effectRank` por alvo; o wrapper especializado ainda rejeitava Homing.

## Contrato entregue

`PowerHomingMultiTargetWeakenUse` contém um request completo de Enfraquecer e
o `effectRank` da parcela. `PowerHomingMultiTargetWeakenRequest` agrega essas
entradas, o orçamento global e a próxima chave de turno. O executor
`executeHomingMultiTargetPowerAttackWithWeaken` valida o alvo, lock, ator,
turno, rank e orçamento; usa ação livre; reaplica o executor unitário com o
rank da entrada; devolve session/eventos e remove ou conserva o alvo conforme
hit/miss.

O `PowerAttackWithWeakenRequest` aceita `effectRank` opcional apenas como
snapshot de composição. A propagação alcança a resistência, `Secondary`,
`Progressive` e as agendas já existentes; sem o campo, o comportamento legado
continua usando `power.rank`.

## Invariantes

- Split inicial consome uma ação padrão e faz uma checagem independente por
  alvo.
- Cada retry faz uma checagem livre por turno e consome uma tentativa global.
- A resistência, perda, `WeakenedTrait.maximum`, `Secondary` e
  `Progressive` usam o rank da parcela; Homing nunca cria rank novo.
- Hit remove o alvo da fila, inclusive se a resistência for bem-sucedida ou o
  efeito estiver capped; miss ordinário mantém o alvo.
- Requests legados sem `effectRank` continuam válidos e sem alteração de
  identidade.

## Fora de escopo

Homing multi-alvo com Dano/Aflição, scheduler global, persistência/replay,
autorização, UI, sentidos, ocultação automática, Countered observado, troca de
alvo, geometria e adapter remoto.

## Validação

RED/GREEN focado para publicação, rank reduzido, hit, miss ordinário, ação
livre e session; regressão completa, typecheck, lint, Prettier, build e diff
check.

## Links

- [[_Pesquisa - Homing]]
- [[_Pesquisa - Homing Multiattack Split]]
- [[_Pesquisa - Homing Multiattack Weaken]]
- [[_Pesquisa - Split Weaken]]
- [[_Tarefas - Desenvolvimento M&M]]
