# Concentration Weaken em Multiattack e Split — Plano de Implementação

> **Para agentes:** executar tarefa a tarefa com TDD e SDD. Atualizar as
> caixas de seleção somente após observar a evidência correspondente.

**Objetivo:** permitir que `Multiattack` e `Split` publiquem as manutenções de
`Concentration Weaken` por alvo sem alterar a resolução inicial.

**Arquitetura:** extrair um pequeno construtor compartilhado a partir do
resultado de `resolvePowerWeakenAfterHit`. O construtor exige perda efetiva e a
marca `WeakenedTrait.concentration`; os wrappers retornam uma solicitação
opcional por alvo e uma coleção agregada. A manutenção unitária continua lendo
o rank efetivo do ledger.

**Especificação:**
`docs/superpowers/specs/2026-09-06-concentration-weaken-multi-target-design.md`

## Tarefa 1: testes RED de composição

**Arquivos:**

- Modificar: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`
- Modificar: `src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

- [x] Adicionar fixture do extra `concentracao-enfraquecer` e verificar uma
      solicitação por alvo enfraquecido em Multiattack.
- [x] Verificar Split com rank reduzido na manutenção unitária.
- [x] Verificar miss, resistência, capped e ausência do extra sem solicitação;
      preservar a rejeição atual antes da produção.
- [x] Rodar os dois arquivos e observar RED: 4 falhas esperadas pela rejeição
      existente dos wrappers.

## Tarefa 2: construtor compartilhado e Multiattack

**Arquivos:**

- Modificar: `src/modules/power-uses/domain/execute-concentration-power-weaken.ts`
- Modificar: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts`

- [x] Criar construtor compartilhado para a solicitação a partir do resultado
      de Weaken.
- [x] Adicionar campos `concentration` por alvo e `concentrationWeakens` ao
      resultado agregado.
- [x] Remover somente a rejeição do extra específico; manter a validação da
      falha genérica e os contratos de ação/eventos.
- [x] Rodar foco de Multiattack e Weaken unitário: 23 testes passaram.

## Tarefa 3: Split com rank efetivo

**Arquivos:**

- Modificar: `src/modules/power-uses/domain/execute-power-attack-split-weaken.ts`
- Modificar: `src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

- [x] Adicionar os mesmos campos por alvo e agregado.
- [x] Usar o ledger produzido pela parcela reduzida e provar a CD reduzida na
      manutenção unitária.
- [x] Preservar Secondary, Progressive, miss e resistência.
- [x] Rodar todos os testes focados da composição: 32 testes passaram.

## Tarefa 4: gates, documentação e publicação

- [x] Rodar regressão completa (198 arquivos/1.951 testes), typecheck, lint,
      Prettier e build; o diff check será feito no stage final.
- [x] Atualizar a nota de pesquisa, tarefas, backlog, mapa, índice, gaps e
      diário no Obsidian com PDF, inferência, limites e números reais.
- [x] Commitar `9c81eba` e publicar em `origin/release/general`; manter
      `origin/main` intacta.
- [x] Registrar o hash, reabrir o backlog e selecionar a próxima fatia.
