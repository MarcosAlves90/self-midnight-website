# SDD ledger — Projeção de Enfraquecer em perícias

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Spec: `docs/superpowers/specs/2026-09-03-weakened-trait-projection-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-weakened-trait-projection.md`
- Source: PDF primário em inglês, Cap. 3, p. 107, e Cap. 6, p. 186
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Testes de somatório, isolamento e projeção direta | complete |
| 2 | Leitura imutável do saldo enfraquecido | complete |
| 3 | Perícias normal, fixa, Maestria, equipe, oposição e comparação | complete |
| 4 | Gates, documentação Obsidian e publicação | complete |

## Decisions

- O saldo é somado por participante e `traitId` normalizado, permitindo mais de
  uma fonte de Enfraquecer sem duplicar ou perder a perda ativa.
- Uma habilidade enfraquecida reduz o primeiro modificador de qualquer perícia
  que dependa dela; uma perícia enfraquecida reduz somente o segundo modificador.
- A sessão e o participante são opcionais para manter chamadas legadas puras;
  quando a projeção é solicitada, os dois são obrigatórios.
- Comparações diretas usam a perda da própria perícia, pois o contrato atual de
  comparação trabalha com ranks e não recebe a habilidade associada.
- Os IDs de ficha são comparados sem caixa e acentos (`FOR`, `for`), mas não há
  alias automático entre ID e nome para evitar aplicar a perda ao traço errado.

## TDD evidence

- RED: o getter inexistente e a projeção sem sessão produziram duas falhas
  esperadas antes da implementação.
- GREEN: 13 testes focados passaram após o núcleo; a integração adicionou 2
  testes para equipe, oposição e comparação.

## Verification

- `npm test -- --run`: passou — 126 arquivos e 833 testes.
- `npm run type`: passou.
- `npm run lint`: passou — 0 erros e 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- `npm run build`: passou — 18 rotas geradas; permanece o aviso conhecido de
  edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Prettier: os arquivos novos e a sessão atualizada foram validados; três
  resolvers já divergiam do formato anterior e tiveram seus hunk de
  formatação não funcional preservados.

## Publication

- Commit funcional: `102cb4d feat(skill-resolution): project weakened traits`.
- Notas Obsidian atualizadas com a regra do PDF inglês, cobertura, limites e
  links para esta spec/plano.
- Target: `origin/release/general`; `origin/main` permanece inalterada.
