# Plano — Propagação da política de recuperação de Weaken

## Identidade

- Especificação: `docs/superpowers/specs/2026-09-06-weaken-recovery-policy-propagation-design.md`
- Branch: `release/general`
- Fonte normativa: PDF inglês, Cap. 6, pp. 186–187

## Task 1 — Contratos, produtores e TDD

1. Adicionar o campo opcional aos requests single/simultaneous e aos targets
   split/multiattack.
2. Centralizar a validação runtime do campo com o type guard do domínio de
   sessão, incluindo rejeição de propriedade herdada.
3. Encaminhar o valor ao ledger em single, simultaneous, split e multiattack;
   transportar Secondary/Homing; preservar o valor em continuações via estado.
4. Manter o comportamento legado quando o campo não existe.
5. Rodar RED/GREEN focado e validar imutabilidade/isolamento por target.

## Task 2 — Conhecimento e publicação

1. Atualizar a nota de pesquisa, mapa, gaps, backlog, tarefas e diário no
   Obsidian com escopo, testes, hash e limites.
2. Rodar regressão completa, typecheck, lint, build, Prettier e diff check.
3. Commitar e publicar na `origin/release/general`; não tocar `origin/main`.

## Guardrails

- Não inferir `Toughness` por `kind`, `traitId`, label ou descritor.
- Não criar mapa de políticas por trait nesta fatia.
- Não alterar regras de perda, resistência, limite cumulativo ou ordem de
  eventos.
- Não adicionar persistência, UI ou reparo sem contrato próprio.
