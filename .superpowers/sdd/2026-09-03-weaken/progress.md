# SDD ledger — Enfraquecer

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Spec: `docs/superpowers/specs/2026-09-03-weaken-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-weaken.md`
- Source: PDF primário em inglês, Cap. 6, p. 186
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Testes vermelhos de ataque, salvamento, margem, acúmulo, limite e recuperação | complete |
| 2 | Ledger transitório `weakenedTraits` e recuperação por turno | complete |
| 3 | Executor de ataque + salvamento + aplicação de Enfraquecer | complete |
| 4 | Configuração de resistência e característica no construtor | complete |
| 5 | Gates, documentação Obsidian e publicação | complete |

## Decisions

- `Weaken` usa o ataque existente e só abre o salvamento depois de um acerto.
- A perda é calculada como `CD - resultado`, limitada à graduação do efeito e
  ao saldo restante da mesma combinação poder/efeito/característica.
- `weakenedTraits` é estado transitório separado de `temporaryModifiers`, pois
  um representa pontos temporariamente perdidos e o outro bônus/penalidades de
  testes.
- O evento carrega o estado resultante da entrada; isso torna a atualização
  idempotente por identidade e mantém a recuperação observável.
- A característica é um `traitId` explícito; aplicar a redução nos valores
  derivados da ficha será uma próxima fatia de adaptadores.

## TDD evidence

- RED: os testes falharam antes da implementação porque o evento de sessão e o
  executor de Enfraquecer não existiam.
- GREEN: 8 testes focados do estado e executor passaram; depois 1 teste de
  registro/configuração da UI também passou.

## Verification

- `npm test -- --run`: passou — 123 arquivos e 828 testes.
- `npm run type`: passou.
- `npm run lint`: passou — 0 erros e 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- `npx prettier --check` nos arquivos da fatia: passou após formatação dos
  três arquivos de implementação que divergiam.
- `git diff --check`: passou.
- `npm run build`: passou — compilação Turbopack, 18 rotas geradas; permanece
  somente o aviso conhecido de edge runtime desabilitando static generation
  nessa página.

## Publication

- Commit funcional: `5f41688` — `feat(combat): support weaken effects`.
- Notas Obsidian atualizadas com a regra do PDF inglês, cobertura, limites e
  links para esta spec/plano.
- Target: `origin/release/general`; `origin/main` permanece inalterada.
