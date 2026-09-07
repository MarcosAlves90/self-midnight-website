# Plano — restrições de ataque por Absent Ability

## Objetivo

Aplicar as duas restrições de ataque explicitamente descritas no PDF inglês ao
projetor de restrições de ataque da sessão, que já é consultado pelo fluxo de
execução de ataques de poderes.

## Arquivos

- Modificar: `src/modules/session-state/domain/session-attack-restriction.ts`
- Testar: `src/modules/session-state/domain/session-attack-restriction.test.ts`
- Modificar: `src/modules/session-state/index.ts` somente se o novo tipo exigir
  exportação adicional.

## Sequência TDD

- [x] Adicionar casos RED para `DES` ausente em `close`/`ranged`, `LUT` ausente
      em `close`, coexistência e preservação de `other`/`ranged`.
- [x] Executar o foco e confirmar que os casos RED falham contra o contrato
      atual.
- [x] Implementar o menor mapeamento explícito, preservando `Debilitated`.
- [x] Executar foco e regressões de sessão/poderes em GREEN.
- [x] Rodar typecheck, lint, Prettier, build, suíte integral e diff check.
- [x] Atualizar Obsidian, marcar este plano e publicar em
      `origin/release/general`.

## Resultado técnico até aqui

- RED: foco inicial `4` casos novos falhando, sem regressão nos `4` casos
  existentes.
- GREEN: foco de sessão/poderes `41/41`; regressão de `session-state` e
  `power-uses` `1.136/1.136`; suíte integral `205/2.047` testes.
- Gates: typecheck passou; lint passou com `0` erros e `4` avisos históricos;
  Prettier, build e diff check passaram. O build mantém apenas os avisos já
  conhecidos de Edge Runtime e `module.register()`.
- Escopo: `DES` ausente retorna `physical-forbidden` em `close`/`ranged`,
  `LUT` ausente retorna `close-forbidden` somente em `close`, e `other` não é
  classificado como físico.

## Resultado final

- Obsidian atualizado com nota de pesquisa, README, índice, mapa de cobertura,
  gaps, backlog, tarefas e diário.
- Implementação `def2d91` publicada em `origin/release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Limites de segurança

- não alterar `origin/main`;
- não classificar ataques `other` como físicos sem regra normativa explícita;
- não substituir `Debilitated` por `Absent Ability`;
- não tocar na resolução genérica de checks nesta fatia.
