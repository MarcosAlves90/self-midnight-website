# Retentativa temporal de Healing — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. Publique somente após a validação final.

**Goal:** permitir nova tentativa de Cura após um minuto explícito, mantendo a
`PowerCureRetry` por Esforço Extra como contrato separado.

**Architecture:** adicionar uma operação fina no executor de Cura que valida a
falha anterior e delega a nova utilização ao mesmo núcleo de Cura, com o
consumidor normal de ação.

**Fonte:** `docs/superpowers/specs/2026-09-04-power-cure-timed-retry-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir sucesso após um minuto, falha posterior, ausência de falha anterior,
  incompatibilidade, intervalo insuficiente e turno não avançado.

- [x] **2. Validar o vínculo temporal**

  Exigir `minutesElapsed >= 1`, falha real do mesmo poder/efeito/ator/alvo e
  identidade do encontro com turno posterior.

- [x] **3. Delegar a retentativa**

  Reutilizar `executePowerCureInternal` com o consumidor normal de ação; não
  aplicar Esforço Extra nem duplicar a recuperação de Dano.

- [x] **4. Validar e expor a API**

  Exportar tipos e executor, rodar testes focados, suíte, typecheck, lint,
  Prettier, diff check e build.

- [x] **5. Registrar e publicar**

  Atualizar SDD/Obsidian com fonte, limites, evidência e próximo gap; fazer
  commit funcional e push em `origin/release/general`, sem tocar `main`.

## Validation evidence

- `npm test`: 140 arquivos, 997 testes aprovados.
- `npm run type`: aprovado.
- `npm run lint`: 0 erros e 4 avisos preexistentes fora da fatia.
- Prettier, `git diff --check` e `npm run build`: aprovados.

## Publication

- Commit funcional: `ffec75c`, publicado em `origin/release/general`.
- Commit documental: pendente.
