# Agenda persistente de Aflição Progressiva

## Status

Proposta para implementação nesta fatia.

## Autoridade da regra

A fonte normativa é o PDF em inglês fornecido pelo usuário, *Mutants &
Masterminds Deluxe Hero's Handbook*, Cap. 6, p. 149. Depois de uma falha
inicial, a vítima faz um novo salvamento no começo da rodada seguinte; uma
falha aumenta o efeito exatamente um grau, um sucesso encerra o efeito, e o
terceiro grau exige recuperação externa.

## Evidência no código

`executeProgressiveAfflictionSave` já resolve o salvamento e atualiza a
sessão, mas `advanceEncounterTurn` só recebe pedidos transitórios agrupados
por participante. O encontro não preserva a aplicação inicial, não deriva o
próximo vencimento e não agenda a manutenção seguinte após uma falha.

## Contrato

- `ProgressiveAfflictionSchedule` identifica a fonte lógica e a ocorrência
  temporal do efeito, com `initialTurnKey` e `dueTurnKey` determinísticos.
- O vencimento é o começo da rodada seguinte do alvo, não o fim do turno do
  atacante.
- A fila é persistida em `EncounterState` e manipulada por eventos de
  substituir, enfileirar e consumir.
- Uma mesma ocorrência é idempotente; aplicações da mesma fonte em rodadas
  diferentes permanecem independentes.
- Uma aplicação inicial que falha e deixa estágio abaixo do terceiro cria uma
  agenda no resultado do ataque.
- Ao executar uma agenda persistida, sucesso remove a agenda; falha que ainda
  deixa estágio abaixo do terceiro cria automaticamente o próximo vencimento.
- A API explícita `progressiveAfflictionSaves` continua disponível e não passa
  a gerar agendas automaticamente, preservando o comportamento legado.
- Dados sem agenda continuam válidos; a integração é opcional no estado.

## Não objetivos

- Não alterar a resolução do salvamento nem a regra de recuperação do terceiro
  grau.
- Não adicionar persistência remota, replay de sessão ou UI.
- Não habilitar Progressiva em Multiattack ou Split, que continuam fora deste
  compositor unitário.
- Não resolver ainda bônus de personagem não serializados no pedido de
  manutenção.

## Critérios de aceitação

- Uma agenda criada em `1:bob` para alvo `alice` vence em `2:alice`.
- O estado do encontro mantém a agenda entre avanços e a consome somente no
  turno devido.
- Uma falha em estágio 1 agenda estágio 2 para a rodada seguinte; sucesso não
  agenda novamente; terceiro grau exige recuperação externa.
- Ataque unitário com Progressiva expõe a agenda somente após hit e falha de
  resistência abaixo do terceiro grau.
- Agendas consecutivas da mesma fonte não se substituem indevidamente.
- Testes focados, suíte completa, typecheck, lint, formatação, build e
  `git diff --check` passam.
