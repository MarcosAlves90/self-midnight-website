# Journal versionado de eventos de sessão Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persistir e reconstruir eventos de sessão em um envelope JSON versionado sem perder `recoveryPolicy`.

**Architecture:** Adicionar um módulo puro ao domínio de `session-state` para validar, clonar, ordenar, serializar, parsear e reproduzir `SessionEventRecord`. A decisão de escrita fica em função pura; nenhum adapter, relógio ou transporte entra no reducer.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, TypeScript compiler, Next build.

**Spec:** `docs/superpowers/specs/2026-09-06-session-event-journal-design.md`

## Global Constraints

- A fonte normativa é o PDF inglês de M&M, Cap. 6, pp. 186–187; JSON/replay são infraestrutura, não regra do livro.
- `recoveryPolicy` deve sobreviver ao round-trip e ao replay sem inferência por `ParticipantSessionState.kind`.
- Metadata (`eventId`, `revision`, `recordedAt`, `source`) é fornecida externamente.
- Não adicionar storage, UI, auditoria de campo ou migração automática nesta fatia.
- Não tocar `origin/main`; a publicação será em `origin/release/general`.

---

### Task 1: Journal, replay e TDD

**Files:**

- Create: `src/modules/session-state/domain/session-event-journal.ts`
- Create: `src/modules/session-state/domain/session-event-journal.test.ts`
- Modify: `src/modules/session-state/index.ts`

**Interfaces:**

- Consumes: `SessionEvent`, `SessionState`, `createSessionState` e `applySessionEvent`.
- Produces: `createSessionEventJournal`, `appendSessionEventRecord`, `serializeSessionEventJournal`, `parseSessionEventJournal`, `replaySessionEventJournal` e `classifySessionEventRecordWrite`.

- [ ] **Step 1: Write the failing tests**

Criar records de `register-participant` e `apply-weakened-trait` com
`recoveryPolicy: "manual"`. Cobrir:

```ts
const journal = createSessionEventJournal([weakenRecord, registerRecord]);
const parsed = parseSessionEventJournal(serializeSessionEventJournal(journal));

expect(parsed.records.map(({ revision }) => revision)).toEqual([1, 2]);
expect(
  replaySessionEventJournal(parsed).participants["object-1"],
).toMatchObject({
  kind: "object",
  weakenedTraits: [expect.objectContaining({ recoveryPolicy: "manual" })],
});
```

Adicionar testes para journal imutável, append de revision nova, IDs/revisões
duplicados, JSON/version inválidos, estado inicial não mutado e decisões
`append`/`duplicate`/`conflict` com conteúdo divergente.

- [ ] **Step 2: Run focused tests to verify RED**

Run:

```bash
npx vitest run src/modules/session-state/domain/session-event-journal.test.ts
```

Expected: falha porque o módulo e as funções públicas ainda não existem.

- [ ] **Step 3: Write the minimal implementation**

Implement o envelope `version: 1`, validação de metadata, cópia profunda dos
eventos com `structuredClone`, ordenação estável por `revision`, JSON
serialize/parse, append sem mutação, fingerprint determinístico de chaves
ordenadas e replay por `applySessionEvent`. Exportar tipos e funções pelo
barrel `src/modules/session-state/index.ts`.

- [ ] **Step 4: Run focused tests to verify GREEN**

Run o mesmo comando focado e esperar todos os testes passarem.

- [ ] **Step 5: Run the session-state regression**

```bash
npx vitest run src/modules/session-state
```

Expected: todos os testes de sessão passam, inclusive os de política de
recuperação automática/manual.

### Task 2: Conhecimento, gates e publicação

**Files:**

- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Session Event Journal.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: PDF primário, contratos do reducer e resultados dos gates.
- Produces: documentação rastreável, próximo gap e publicação da API pura.

- [ ] **Step 1: Update the knowledge base**

Registrar que o journal preserva `recoveryPolicy`, que metadados são externos,
que replay usa o reducer único e que storage/auditoria de campo continuam
separados.

- [ ] **Step 2: Run full verification**

Executar suíte completa, typecheck, lint, Prettier direcionado, build e
`git -c core.whitespace=cr-at-eol diff --check`.

- [ ] **Step 3: Commit and publish**

```bash
git add src/modules/session-state/domain/session-event-journal.ts src/modules/session-state/domain/session-event-journal.test.ts src/modules/session-state/index.ts docs/superpowers/specs/2026-09-06-session-event-journal-design.md docs/superpowers/plans/2026-09-06-session-event-journal.md
git commit -m "feat: add versioned session event journal"
git push origin release/general
```

- [ ] **Step 4: Verify remote state**

Confirm branch limpa, `HEAD` igual a `origin/release/general` e
`origin/main` sem alteração.
