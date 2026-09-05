# Plano: execução de Nulificar

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-design.md`  
**Data:** 2026-09-04

## Estratégia

Fatia vertical pequena: contrato de request/result, executor composto sobre o
ataque existente, integração no dispatcher e export público. TDD será seguido
na ordem RED → GREEN → regressão. O estado do encontro só será alterado pelo
ataque já existente; a decisão de nulificação será retornada como dado puro.

## Tarefas

- [x] 1. Escrever testes RED do executor em
      `src/modules/power-uses/domain/execute-power-nullify.test.ts`:
      validação de efeito/role, miss sem oposição, hit com sucesso e falha,
      resistência `max(rank, Will)` do usuário, resistência apenas por rank do
      sujeito, perfil de ação/alcance, ação/ataque preservados e ausência de
      mutação.
- [x] 2. Rodar o teste focado e confirmar a falha por módulo/contrato ausente.
- [x] 3. Implementar `execute-power-nullify.ts` com validação local mínima,
     composição de `executePowerAttack` e `resolveOpposedCheck`.
- [x] 4. Rodar os testes focados e ajustar apenas o comportamento coberto.
- [x] 5. Estender `PowerUseRequest`/`PowerUseResult` e o dispatcher para
     `kind: "nullify"`; adicionar teste de export e execução pela API pública.
- [x] 6. Rodar testes focados do executor e do índice público.
- [x] 7. Rodar regressão completa, typecheck, lint, build, Prettier nos arquivos
     tocados e `git diff --check`.
- [x] 8. Atualizar o vault Obsidian: índice, mapa de cobertura, gaps, backlog,
     tarefas e nota de pesquisa desta fatia; verificar wikilinks e alvos.
- [x] 9. Fazer commit Conventional Commit e push para
      `origin/release/general`; registrar hash e validações.

## Riscos e contenções

- `resolveOpposedCheck` possui desempate próprio; o roller injetado cobrirá
  também esse caminho se necessário, sem duplicar a lógica.
- A regra de `targetRole` evita assumir que toda tentativa mira o usuário do
  efeito, mas não tenta modelar o registry de efeitos nesta fatia.
- Como a nulificação persistente ainda não tem contrato de estado, nenhum
  efeito será removido ou marcado implicitamente.
