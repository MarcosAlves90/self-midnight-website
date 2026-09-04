# SDD ledger — Recuperação Instantânea em Aflição

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Spec: `docs/superpowers/specs/2026-09-03-affliction-instant-recovery-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-affliction-instant-recovery.md`
- Source: PDF primário em inglês, Cap. 6, p. 150
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Duração instantânea e escopo no executor | complete |
| 2 | Duração nas condições extras | complete |
| 3 | Testes e validação completa | complete |
| 4 | Notas Obsidian e publicação | complete |

## Decisions

- `Recuperação Instantânea` é reconhecida somente quando alcança `aflicao`.
- Para duração efetiva `instantaneo`, a condição recebe uma rodada de duração;
  o mecanismo de avanço de rodada existente faz a remoção automática.
- Durações sustentada, concentração, contínua e permanente permanecem sem
  prazo derivado até o motor possuir estado explícito para encerramento do
  efeito.

## TDD evidence

- RED: três testes falharam antes da implementação — duração ausente na
  condição, não expiração no avanço e duração ausente nas condições extras.
- GREEN: o arquivo de executor passou com 24 testes após a implementação.

## Remaining validation

## Verification

- `npm test -- --run`: passou — 121 arquivos e 820 testes.
- `npm run type`: passou.
- `npm run lint`: passou — 0 erros e 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- `npm run build`: passou — 18 rotas estáticas geradas; permanece o aviso
  conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Prettier direcionado: passou no executor, spec, plano e ledger; o teste
  mantém somente uma formatação preexistente fora da fatia.

## Publication

- Commit funcional: `1d2deaf` — `feat(combat): support instant affliction recovery`.
- Notas Obsidian atualizadas em `6.1 [AI SYSTEM]`, incluindo a troca da fonte
  primária operacional para o PDF inglês, a cobertura, os limites e os links.
- Target: `origin/release/general`; `origin/main` permanece inalterada.
