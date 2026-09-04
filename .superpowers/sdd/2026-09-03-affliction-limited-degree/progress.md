# SDD ledger — Grau Limitado em Aflição

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Spec: `docs/superpowers/specs/2026-09-03-affliction-limited-degree-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-affliction-limited-degree.md`
- Source: PDF primário em inglês, Cap. 6, p. 150
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contagem de aplicações e testes | complete |
| 2 | Teto de estágios no executor | complete |
| 3 | Reflexo do teto na UI | complete |
| 4 | Revisão, gates, Obsidian e publicação | complete |

## Decisions

- Uma aplicação é uma instância do modificador sem rank ou uma unidade da
  graduação efetiva do modificador; o escopo `appliesTo` é obrigatório para a
  contagem.
- O teto é `max(1, 3 - min(2, aplicações))`; estágios acima dele não entram no
  contrato de execução.
- A contagem compartilhada também corrige `Condição Extra`, cujo custo por
  graduação já permitia mais de uma aplicação na mesma instância.

## TDD evidence

- RED mostrou que uma e duas aplicações ainda deixavam três estágios.
- GREEN passou com teto 2, teto 1 por rank 2 e preservação quando o escopo não
  alcança Aflição.

## Remaining validation

## Verification

- `npm test -- --run`: passou — 121 arquivos e 815 testes.
- `npm run type`: passou.
- `npm run lint`: passou — 0 erros e 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- `npm run build`: passou — 18 rotas estáticas geradas; permanece o aviso
  conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Prettier: passou nos novos helpers, specs, planos e ledgers; componentes
  legados receberam somente as linhas funcionais da integração.

## Publication

- Commit funcional: `4c44cd1` — `feat(combat): limit affliction degrees`.
- Notas Obsidian atualizadas em `6.1 [AI SYSTEM]` com fonte, cobertura,
  invariantes e links relacionados.
- Target: `origin/release/general`; `origin/main` permanece inalterada.
