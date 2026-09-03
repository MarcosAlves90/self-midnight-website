# SDD ledger — hero point recovery

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição de recuperação e testes | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- A recuperação recebe a instância de condição explicitamente para evitar remoção ambígua.
- Somente `tonto`, `fatigado` e `atordoado` são removidos nesta fatia; `exausto → fatigado` exige transformação de componentes e permanece pendente.
- O gasto e a remoção são duas transições puras ordenadas; se a validação falha, nenhuma cópia intermediária é exposta.

## Evidence

- Sucesso decrementa exatamente um ponto heroico, preserva dano/fadiga e remove a condição indicada.
- Eventos retornam `spend-hero-point` antes de `remove-condition`.
- Saldo, participante, instância ou condição inválidos não alteram o estado recebido.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/hero-point-uses` — 3 arquivos, 21 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 81 arquivos, 523 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
