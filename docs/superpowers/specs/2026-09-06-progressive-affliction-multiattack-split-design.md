# Design: Progressive Affliction em Multiattack e Split

**Data:** 2026-09-06  
**Status:** aprovado pelo pedido contínuo de desenvolvimento  
**Escopo:** executores de Aflição composta

## Problema

Os wrappers de Aflição em Multiattack e Split rejeitam `Progressive`, embora o
motor já resolva o hit e a resistência por alvo e já possua a operação de
manutenção progressiva. Isso deixa a composição incompleta e impede que cada
alvo mantenha sua própria ocorrência temporal.

## Evidência e autoridade

- PDF inglês, Cap. 6, p. 149: Progressive mantém a Aflição após falha e aumenta
  exatamente um grau no início da próxima rodada; uma resistência bem-sucedida
  encerra o efeito.
- PDF inglês, Cap. 6, p. 195: Multiattack pode aplicar-se a qualquer efeito que
  exige ataque, com um ataque por alvo e falhas independentes.
- PDF inglês, Cap. 6, p. 196: Split divide um efeito resistível entre alvos,
  faz um ataque contra cada um e aplica o efeito no rank reduzido.
- A combinação é uma inferência de composição dessas regras gerais; o código
  não deve transformar uma falha de um alvo em falha de outro.

## Decisão

1. Remover somente a rejeição de `Progressive` nos wrappers de Aflição.
2. Após uma aplicação efetiva em cada alvo, publicar uma
   `ProgressiveAfflictionSchedule` independente.
3. Expor a agenda opcional no resultado de cada alvo e uma coleção agregada no
   resultado composto.
4. Em Split, criar o request de manutenção com uma cópia do poder cujo rank é
   o rank alocado ao alvo; Multiattack conserva o rank total.
5. Reutilizar a fábrica/eligibilidade existente de Aflição Progressive para
   não duplicar a regra de não agendar resistência bem-sucedida ou terceiro
   grau.

`Concentration` continua rejeitado: manutenção exige uma ação padrão contínua
do usuário, e esse contrato não é equivalente a uma agenda automática.

## Invariantes

- miss, resistência bem-sucedida, ausência de aplicação e terceiro grau não
  criam agenda;
- uma agenda pertence a exatamente um alvo e conserva seu `conditionInstanceIdPrefix`;
- Split nunca volta ao rank total na manutenção;
- os arrays de Secondary Effect, eventos e sessão permanecem independentes por
  alvo;
- requests, agendas e estados retornados não compartilham mutabilidade externa.

## Fora de escopo

- Progressive + Concentration, Homing, Reaction ou outras composições sem
  contrato explícito;
- Firebase, replay/storage (cobertos pela fatia de journal), UI e geometria;
- alteração das regras de terceiro grau ou recuperação externa.

## Critérios de aceite

- testes RED removem as duas rejeições e demonstram a ausência de agendas;
- testes GREEN cobrem duas agendas independentes em Multiattack e Split,
  incluindo ranks reduzidos;
- regressão, typecheck, lint, Prettier, build e diff check passam;
- documentação Obsidian registra a inferência, a fonte primária, limites e
  publicação em `origin/release/general` sem alterar `origin/main`.
