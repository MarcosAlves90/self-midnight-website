# Recursos de sessão — Implementation Plan

> **Para agentes:** executar por tarefas pequenas em TDD, usando `superpowers:subagent-driven-development`. Cada tarefa funcional termina com teste e commit independente.

**Objetivo:** adicionar pontos heroicos e esforço extra ao estado puro de sessão, com migração segura de estados antigos.

**Arquitetura:** manter toda regra em `src/modules/session-state/domain`; `SessionState` não importa encontro, React, Firebase ou persistência. O `turnKey` é fornecido pelo consumidor e a fadiga do esforço extra tem aplicação explícita.

**Spec:** `docs/superpowers/specs/2026-09-03-session-resources-design.md`

## Restrições globais

- Pontos heroicos são separados de `extraPoints` e do orçamento permanente.
- Participante novo começa com um ponto heroico e esforço extra sem uso.
- Esforço extra só pode ser usado uma vez para o mesmo `turnKey` e gera uma fadiga pendente.
- Estados legados ausentes são normalizados; valores inválidos presentes são rejeitados.
- Transições não mutam estado, evento, participante, condições ou objetos de esforço.
- Benefícios e propósitos são contratos tipados, mas seus efeitos jogáveis ficam fora desta fatia.

## Task 1: Contratos, transições e testes de domínio

**Arquivos:**

- Modificar `src/modules/session-state/domain/types.ts`
- Modificar `src/modules/session-state/domain/session-state.ts`
- Modificar `src/modules/session-state/domain/session-state.test.ts`

### TDD

- [ ] Adicionar testes RED para defaults, concessão/gasto de ponto, saldo esgotado, esforço extra por turn key, fadiga pendente/aplicada, entradas inválidas, imutabilidade e migração legada.
- [ ] Rodar `npm test -- --run src/modules/session-state/domain/session-state.test.ts` e confirmar falhas por contratos/eventos ausentes.
- [ ] Implementar os tipos, validadores, normalização e transições mínimas.
- [ ] Rodar o mesmo teste focado e confirmar GREEN.
- [ ] Rodar `npm run type` e corrigir apenas incompatibilidades da mudança.
- [ ] Commitar `feat(session-state): add hero points and extra effort`.

## Task 2: API pública e contrato de compatibilidade

**Arquivos:**

- Modificar `src/modules/session-state/index.ts`
- Modificar `src/modules/session-state/index.test.ts`
- Modificar `.superpowers/sdd/2026-09-03-session-resources/progress.md`

### TDD

- [ ] Adicionar imports de `HeroPointPurpose`, `ExtraEffortBenefit` e `ExtraEffortState` pelo barrel e confirmar RED.
- [ ] Exportar os tipos novos, preservando exports anteriores.
- [ ] Rodar teste público e `npm run type`.
- [ ] Registrar a Task 2 como concluída no ledger.
- [ ] Commitar `feat(session-state): expose session resource API`.

## Task 3: Revisão e documentação

**Arquivos:**

- Atualizar as notas Obsidian `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md`, `08 Gaps - Complicações e Narrativa.md` e `10 Backlog Priorizado - Plataforma M&M.md`.
- Atualizar `.superpowers/sdd/2026-09-03-session-resources/progress.md` com revisão, gates e limitações.

### Validação final

- [ ] Fazer revisão independente do diff completo da fatia.
- [ ] Corrigir achados reais em ciclo RED/GREEN e commit separado.
- [ ] Rodar `npm run type`.
- [ ] Rodar `npm run lint`, registrando warnings preexistentes.
- [ ] Rodar `npm test -- --run`.
- [ ] Rodar `npm run build`.
- [ ] Rodar `git diff --check`.
- [ ] Verificar que `origin/main` não foi alterada e publicar somente `release/general` após todos os gates.

## Definition of Done

- O domínio representa o saldo heroico e o limite de esforço extra sem contaminar ficha permanente.
- O custo de fadiga é explícito, posterior e idempotente.
- Compatibilidade legada é testada e entradas corrompidas não são normalizadas silenciosamente.
- A API pública e a documentação distinguem regra do livro, evidência de código e gaps futuros.
