# SDD Ledger — Moribund Treatment

## Objetivo

Representar a estabilização de um participante Moribundo por outro personagem treinado em Tratamento, com CD 15, sem esconder penalidades circunstanciais, rolagem ou consumo de ação no agregado de sessão.

## Evidência normativa

- `LIVRO — Mutantes & Malfeitores 3ª edição, Cap. 3, seção Tratamento, p. 74:` Tratamento é uma perícia de Intelecto, apenas treinada, e um teste contra CD 15 estabiliza um personagem moribundo com uma ação padrão.
- A perícia não permite autoestabilização; falta de ferramentas médicas apropriadas aplica –5 e deve ser uma circunstância do caso.

## Ciclo TDD

- `RED:` antes da implementação, os testes falharam ao carregar `execute-moribund-treatment`, pois o módulo não existia.
- `GREEN:` `execute-moribund-treatment.test.ts` passou com 6 testes; `combat-consequences/index.test.ts` passou com 9 testes, totalizando 15 testes focados.
- Coberturas exercitadas: sucesso, falha sem evento, autoestabilização, Tratamento não treinado, modificador explícito e imutabilidade.

## Implementação

- `executeMoribundTreatment` valida ator/alvo, exige participantes distintos e Moribundo no alvo antes da rolagem.
- A operação delega a `resolveCharacterSkillCheck` com `skillId: "TRATAMENTO"` e CD fixa 15.
- Sucesso remove somente a instância Moribundo selecionada; falha retorna a mesma sessão e lista de eventos vazia.
- O barrel público exporta a operação e seus tipos.

## Verificação

- `npm test` — 107 arquivos e 683 testes passados.
- `npm run type` — passou.
- `npm run lint` — 0 erros; 4 warnings preexistentes de `import/no-anonymous-default-export` em arquivos fora da fatia.
- `npx prettier --write src/modules/combat-consequences/domain/execute-moribund-treatment.ts src/modules/combat-consequences/domain/execute-moribund-treatment.test.ts` — formatou sem pendências.
- `npm run build` — passou; avisos de runtime/CJS e edge runtime são preexistentes.
- `git diff --check` — passou.

## Documentação

- Atualizados `02 Mapa De Cobertura Atual`, `04 Gaps - Combate, Condições e Recursos De Sessão`, `05 Gaps - Poderes, Limites e Resolução`, `10 Backlog Priorizado - Plataforma M&M` e o diário no vault Obsidian.
- O mapa, o domínio e o backlog agora distinguem Tratamento implementado de Cura e agendamento por rodada ainda pendentes.

## Commits

- `427c3f2 feat(combat): stabilize moribund targets with treatment`
- `docs: finalize moribund treatment ledger` — a publicar após esta atualização.

## Limites e próxima fatia

- Fora desta fatia: Cura, agendamento por rodada, ação padrão, histórico, persistência/sincronização, autorização e UI.
- Próxima fatia recomendada: integrar o efeito `Cura` como uma operação explícita, mantendo a tabela de condições permitidas e modificadores do poder fora de regras implícitas.

## Relações

- [[2026-09-03-moribund-treatment-design]]
- [[2026-09-03-moribund-treatment]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[10 Backlog Priorizado - Plataforma M&M]]
