# Plano — contrato de falha automática de checks

## Objetivo

Representar a decisão normativa de que uma habilidade ausente torna qualquer
check que a requeira automaticamente falho, sem antecipar a modelagem do
resultado/rolagem.

## Arquivos

- Criar: `src/modules/session-state/domain/session-check-restriction.ts`
- Testar: `src/modules/session-state/domain/session-check-restriction.test.ts`
- Modificar: `src/modules/session-state/index.ts`
- Modificar: `src/modules/session-state/index.test.ts` para a API pública.

## Sequência TDD

- [x] Escrever testes para ausência requerida, habilidade diferente,
      participante ausente, `Debilitated`/rank e imutabilidade.
- [x] Executar o foco e confirmar RED.
- [x] Implementar a consulta mínima sobre `hasSessionAbsentAbility`.
- [x] Executar foco, regressão de sessão e teste do barrel em GREEN.
- [x] Rodar typecheck, lint, Prettier, build, suíte integral e diff check.
- [x] Atualizar Obsidian, fechar este plano e publicar em
      `origin/release/general`.

## Resultado técnico até aqui

- RED: o foco não carregou porque o módulo do contrato ainda não existia.
- GREEN: foco e barrel `26/26`; regressão de `session-state` `439` testes;
  suíte integral `206/2.058` testes.
- Gates: typecheck, lint (`0` erros e `4` avisos históricos), Prettier e build
  passaram; diff check permanece obrigatório antes do commit.
- Escopo: retorno puro `automatic-failure` apenas para ausência explícita do
  ID requerido; nenhum `ResolutionResult`, dado ou caller foi alterado.

## Resultado final

- Obsidian atualizado com nota de pesquisa, README, índice, mapa de cobertura,
  gaps, backlog, tarefas e diário.
- Implementação `f8db0df` publicada em `origin/release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Limites

- não fabricar `d20` nem alterar `ResolutionResult`;
- não integrar um caller até uma fatia própria definir sua semântica de
  resultado;
- não tocar `origin/main`.
