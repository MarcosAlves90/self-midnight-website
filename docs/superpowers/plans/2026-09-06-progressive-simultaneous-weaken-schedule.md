# Plano: agenda de Progressive + Simultaneous Weaken

## Fatia 1 — contrato de agenda

- [x] Escrever testes RED para identidade canônica, agenda e consumo.
- [x] Implementar `progressive-simultaneous-weaken-schedule.ts`.
- [x] Exportar o contrato pelo módulo de `power-uses`.

## Fatia 2 — publicação do ataque inicial

- [x] Escrever teste RED para ataque progressivo simultâneo publicar a agenda.
- [x] Reutilizar o cálculo de próximo turno do alvo.
- [x] Adicionar a agenda opcional ao resultado do executor sem alterar
      chamadas legadas.

## Fatia 3 — estado e avanço

- [x] Escrever testes RED para eventos de estado e reentrega no avanço.
- [x] Adicionar a propriedade/eventos ao `EncounterState`.
- [x] Consumir no fim do turno do alvo, executar uma resistência compartilhada
      e reencaminhar apenas quando o efeito continuar ativo.

## Fatia 4 — documentação e verificação

- [x] Atualizar notas Obsidian, índice, gaps, mapa e backlog com a regra do PDF,
      evidência do código, limites e commit.
- [x] Executar foco, suíte, typecheck, lint, Prettier, build e diff check.
- [x] Commitar e publicar somente em `origin/release/general`.
