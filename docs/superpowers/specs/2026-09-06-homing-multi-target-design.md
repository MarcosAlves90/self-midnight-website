# Homing em Multiattack e Split — Especificação

## Objetivo

Permitir que um ataque multi-alvo publique e consuma retries de `Homing` sem
duplicar ação, sem criar um retry ilimitado por alvo e sem perder o rank
efetivo de uma parcela `Split`.

## Autoridade normativa

- PDF inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 193: `Homing` dá ao efeito à distância uma oportunidade adicional de
  acertar; cada rank dá uma checagem adicional, mas continua havendo somente
  uma checagem por rodada. A manutenção exige apenas uma ação livre e permite
  outras ações.
- PDF inglês, Cap. 6, p. 195: `Multiattack` contra múltiplos alvos faz uma
  checagem por alvo na mesma ação padrão; um erro contra um alvo não impede as
  checagens dos demais.
- PDF inglês, Cap. 6, p. 196: `Split` faz uma checagem por alvo e aplica o
  efeito no rank reduzido atribuído àquele alvo.
- O livro não descreve a composição `Homing` + `Multiattack`/`Split` em um
  contrato único. A política de uma fila agregada, um alvo escolhido por
  rodada e orçamento global de tentativas é uma inferência controlada para
  preservar as duas restrições explícitas do livro.

## Evidência do código atual

- `executePowerAttack` já valida o alcance à distância, consome a ação livre
  em um retry unitário e calcula a próxima chave de turno.
- `executePowerMultiattack` e `executePowerSplitAttack` executam a primeira
  checagem com ação padrão e resolvem as demais sem consumir outra ação, mas
  rejeitam `Homing` antes do roller.
- Os wrappers de consequências já encapsulam o resultado do ataque base;
  eles ainda não possuem um executor que reaplique a consequência
  especializada no retry multi-alvo.

## Contrato

1. A resolução inicial continua fazendo uma checagem independente por alvo e
   consumindo uma única ação padrão.
2. Se houver misses e `Homing`, o resultado publica um
   `PowerHomingMultiTargetAttackRequest` com um uso por alvo perdido,
   `attemptsRemaining` igual ao número configurado de aplicações de Homing e
   `nextTurnKey` no próximo turno do ator.
3. O consumidor escolhe explicitamente um `targetId` pendente. Cada execução
   consome uma ação livre, faz no máximo uma checagem e reduz o orçamento em
   uma tentativa. A fila permanece apenas se ainda houver alvos pendentes e
   tentativas disponíveis; o próximo retry é sempre agendado para o próximo
   turno do ator.
4. Um hit remove o alvo escolhido da fila; um miss ordinário o mantém para
   uma eventual tentativa restante. O executor unitário continua responsável
   por rejeitar lock quebrado, turno incorreto, ator incorreto, alcance e
   orçamento inválido.
5. Cada entrada preserva `effectRank`: o rank integral em `Multiattack` e o
   rank reduzido atribuído ao alvo em `Split`.
6. A fila não aplica dano, Aflição ou Enfraquecer. Wrappers especializados
   continuam sendo uma composição posterior e não podem perder esse contrato
   por transformação implícita.

## Fora de escopo

- consequências especializadas no retry, `Reaction`, `Area`, geometria,
  cobertura, linha de visão, ocultação, `Countered`, sentidos, persistência
  remota, replay, autorização e UI;
- escolha automática de alvo ou consumo de mais de uma checagem por rodada;
- alteração da regra de Homing unitário.

## Critérios de aceite

- RED reproduz a rejeição atual de `Homing` nos executores base.
- GREEN aceita a composição e publica uma fila agregada somente para misses,
  com tentativas globais e rank efetivo.
- Um retry escolhido consome uma ação livre e não permite dois retries no
  mesmo turno; o alvo acertado sai da fila e o alvo que erra permanece.
- Multiattack e Split compartilham o executor sem duplicar a política.
- Regressão, typecheck, lint, Prettier, build e diff check passam.
