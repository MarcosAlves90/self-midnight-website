# Encounter UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Entregar uma tela efêmera de encontro que use fichas reais e `EncounterState` para iniciativa, turno, ações e Delay.

**Architecture:** Um repositório de encontros possui implementação Firebase (Firestore realtime + API autenticada para mutações) e implementação local (storage/event bus). O administrador configura usuários convidados; participantes apenas assinam encontros autorizados e enviam eventos do próprio turno. `EncounterState` permanece a fonte de verdade; fichas não são mutadas.

**Tech Stack:** Next.js App Router, React client components, TypeScript, Vitest, componentes shadcn existentes, módulo `encounter-state`.

**Spec:** `docs/superpowers/specs/2026-09-07-encounter-ui-design.md`

## Global constraints

- Não alterar `origin/main`, não fazer push nesta fatia.
- Usar o PDF em inglês fornecido como fonte primária e atualizar o Obsidian ao finalizar.
- Não implementar ataques/efeitos nesta fatia.
- A autorização deve existir na UI, no endpoint e nas regras de leitura do Firestore; não confiar apenas em `isAdmin` do React.
- RED antes de cada implementação; validar com teste focado, typecheck, lint e suite relacionada.
- Preservar o comportamento do modo local sem Firebase.

## Tasks

### 1. Criar contrato persistido e política de autorização

**Files:** `src/services/repository/encounter-repo.ts`, `src/modules/encounter-state/application/encounter-event-policy.ts`, testes correspondentes

- [ ] RED: testar documento, criação, leitura por administrador/participante e rejeição de eventos de usuário externo.
- [ ] GREEN: implementar interfaces e repositórios Firebase/local; aplicar eventos com transação no caminho remoto.
- [ ] REFACTOR: manter serialização e política independentes do React.

### 2. Implementar API e regras de leitura

**Files:** `src/app/api/encounters/route.ts`, `src/app/api/encounters/[encounterId]/events/route.ts`, `firebase/firestore.rules`, testes de rota/política

- [ ] RED: testar criação sem claim, participante externo e evento para outro participante.
- [ ] GREEN: verificar bearer token, claim `admin`, membership, aplicar o domínio e gravar versão transacional.
- [ ] REFACTOR: mensagens e status HTTP coerentes.

### 3. Implementar console administrativo e console participante

**Files:** `src/components/pages/encounter/encounter-console.tsx`, `src/components/pages/encounter/encounter-live-console.tsx`, testes de UI, `encounter-skeleton.tsx`

- [ ] RED: testar que admin vê configuração, não-admin não vê; participante vê turno; ações sem saldo ficam desabilitadas.
- [ ] GREEN: renderizar configuração de usuários, publicação e estado recebido pelo repositório; mutações passam pelo callback autenticado.
- [ ] REFACTOR: centralizar apresentação de turno e evitar estado local duplicado.

### 4. Integrar assinatura, autenticação e rota

**Files:** `src/components/pages/encounter/encounter-page.tsx`, `src/app/dashboard/personagem/encontro/page.tsx`, `src/components/ui/custom/sidebar/app-sidebar.tsx`, `src/contexts/dashboard-runtime-routing.ts`, `AuthContext` local mode

- [ ] RED: testar loading, vazio sem membership, admin e participante.
- [ ] GREEN: assinar encontros disponíveis pelo usuário autenticado, remover `RequireCharacter` da rota, adicionar item na sidebar e manter a rota fora dos providers pesados.
- [ ] REFACTOR: limpar subscriptions e manter fallback local explícito.

### 5. Validar e documentar

**Files:** Obsidian `6.1 [AI SYSTEM]` — README, índice, mapa, backlog, tarefas e nova nota `_Pesquisa - Encounter UI.md`

- [ ] Rodar foco, typecheck, lint, testes completos/build quando a execução permitir.
- [ ] Conferir `git diff --check` e status limpo dos artefatos pretendidos.
- [ ] Registrar fonte primária, decisões, evidências, limites e próximo gap no Obsidian.
- [ ] Criar commit local apenas se todos os gates passarem; não fazer push.
