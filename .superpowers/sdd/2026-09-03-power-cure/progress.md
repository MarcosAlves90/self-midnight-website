# SDD Ledger — Power Cure

## Objetivo

Executar o efeito `cura` contra o dano temporário da sessão, consumindo uma ação declarada e recuperando condições na ordem de severidade sem inferir extras não implementados.

## Evidência normativa

- `LIVRO — Mutantes & Malfeitores 3ª edição, Cap. 5, seção Cura, p. 103:` Cura usa ação padrão e alcance perto; o usuário toca o alvo e faz um teste de Cura contra CD 10.
- Cada grau de sucesso remove uma condição de Dano, começando pela pior; o primeiro sucesso contra Moribundo estabiliza e remove essa condição.
- Cura pode ser usada no próprio usuário se ele puder realizar a ação. Falha exige aguardar um minuto ou usar esforço extra para tentar novamente.

## Ciclo TDD

- `RED:` antes da implementação, os testes falharam ao carregar `execute-power-cure`, pois o módulo não existia.
- `GREEN:` `execute-power-cure.test.ts` passou com 6 testes; `power-uses/index.test.ts` passou com 11 testes, totalizando 17 testes focados.
- Coberturas exercitadas: rank efetivo/CD, estabilização, recuperação ordenada, penalidade após condições, auto-Cura, falha sem sessão alterada, ação consumida, efeito inválido e imutabilidade.

## Implementação

- `executePowerCure` resolve o perfil efetivo e rejeita qualquer efeito diferente de `cura`.
- O rank efetivo é o modificador `Cura` de um teste `pericia` contra CD 10; modificadores adicionais são recebidos pelo request.
- A ação (`standard`, `move` ou `free`) é declarada pelo request e consumida via `consumeEncounterAction`.
- Sucesso remove condições `moribundo`, `incapacitado`, `abatido` e `tonto` nessa ordem; graus restantes removem penalidades `-1` da origem `damage-resistance`.
- Falha devolve a sessão original e lista de eventos vazia; `morto` não é recuperado sem o extra Ressurreição.
- O barrel público exporta a operação e seus tipos.

## Verificação

- `npm test` — 108 arquivos e 690 testes passados.
- `npm run type` — passou após corrigir a origem do tipo `EncounterActionType`.
- `npm run lint` — 0 erros; 4 warnings preexistentes de `import/no-anonymous-default-export` em arquivos fora da fatia.
- `npx prettier --write ...execute-power-cure...` e `npx prettier --check ...execute-power-cure...` — passaram.
- `npm run build` — passou; avisos de runtime/CJS e edge runtime são preexistentes.
- `git diff --check` — passou.

## Documentação

- Atualizados `02 Mapa De Cobertura Atual`, `04 Gaps - Combate, Condições e Recursos De Sessão`, `05 Gaps - Poderes, Limites e Resolução`, `10 Backlog Priorizado - Plataforma M&M` e o diário no vault Obsidian.
- O mapa agora separa o uso básico de Cura dos extras, da recuperação completa e do agendamento de Fortitude ainda pendentes.

## Commits

- `28b4882 feat(power-uses): resolve cure effects`
- `docs: finalize power cure ledger` — a publicar após esta atualização.

## Limites e próxima fatia

- Fora desta fatia: Energizante, Ressurreição, Área, À Distância, Empático, Persistente, doenças/venenos, novas tentativas temporizadas, recuperação por descanso/regeneração, histórico, persistência, autorização e UI.
- Próxima fatia recomendada: implementar extras de Cura com capacidades tipadas, começando por `Energizante` ou `Ressurreição`, ou criar um orquestrador explícito para a verificação de Moribundo na virada de rodada.

## Relações

- [[2026-09-03-power-cure-design]]
- [[2026-09-03-power-cure]]
- [[2026-09-03-moribund-treatment-design]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
