# Plan: Runtime explícito de Debilitated por habilidade

> **For the agent executing this plan:** REQUIRED SUB-SKILL: Use
> `superpowers:test-driven-development` for each implementation step.

**Goal:** Projetar as consequências normativas de `Debilitated` a partir de
condições explícitas, sem inferir rank-base ausente.

**Architecture:** Um catálogo puro no `session-state` mapeia IDs estruturados
para habilidades. Projetores existentes reutilizam esse catálogo. O executor
de `PowerAttack` deriva o alcance do efeito para que o guard de `LUT` não
dependa de labels; o executor específico de Moribund recebe a penalidade
contextual de Vigor.

**Tech stack:** TypeScript, Vitest, módulos de domínio existentes.

## Steps

- [x] **Step 1: Registrar o contrato e o limite no SDD**

  Criar a especificação, listar a evidência do PDF e separar condições
  explícitas de conversão automática de `Weakened` e `Absent Ability`.

- [x] **Step 2: Escrever RED do catálogo e das projeções**

  Adicionar testes para o mapeamento das oito condições e para os projetores
  de ação, movimento, awareness, defesa e ataque.

- [x] **Step 3: Implementar o catálogo puro**

  Criar o tipo `DebilitatedAbilityId`, o catálogo de IDs e consultas
  participant-scoped no `session-state`; exportar o contrato público.

- [x] **Step 4: Integrar consequências físicas, mentais e de Luta**

  Reutilizar os guards existentes para `stunned`, `dazed`, `immobile`,
  `defenseless` e `unaware`, preservando precedência e imutabilidade.

- [x] **Step 5: Integrar bloqueio de close e Fortitude de Moribund**

  Derivar o alcance do efeito e bloquear apenas close para `LUT`; adicionar
  –5 de `VIG` debilitado exclusivamente em
  `executeMoribundFortitudeCheck`.

- [x] **Step 6: Rodar GREEN e regressão**

  Executar testes focados, suíte completa, typecheck, lint, Prettier, build e
  diff check; registrar contagens e warnings preexistentes.

- [x] **Step 7: Atualizar o Obsidian**

  Criar nota de pesquisa e atualizar README, índice, mapa de cobertura,
  gaps, backlog, tarefas e diário com regra, evidência, implementação,
  incertezas e links.

- [x] **Step 8: Commit e push**

  Publicar a implementação e o SDD em `origin/release/general`, mantendo
  `origin/main` intocada.

## Resultado

- Implementação publicada em `f487672`.
- Obsidian atualizado com a nota de pesquisa, índices, gaps, backlog, tarefas
  e diário; a conversão automática a partir do rank-base permanece na próxima
  fatia.
