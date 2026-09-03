# SDD ledger — encounter action conversion

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD
- Spec: `docs/superpowers/specs/2026-09-03-encounter-action-conversion-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-encounter-action-conversion.md`

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Transição de domínio e testes | complete |
| 2 | Helper e contrato público | complete |
| 3 | Revisão, documentação e gates | in progress |

## Decisions

- A conversão é um evento próprio, não uma chamada especial a `spend-action`, para manter a intenção auditável.
- Nesta fatia somente `standard → move` é permitido; conversão inversa, ação extra, reação e ações livres ficam separadas.
- A origem é decrementada e o destino incrementado na mesma transição pura, evitando estado parcial observável.
- O helper público monta o evento e delega todas as regras ao `encounter-state`.

## Evidence

- O ciclo vermelho falhou em 3 testes porque `convert-action` ainda caía no erro de tipo de evento inválido.
- O ciclo verde passou com conversão válida, saldo esgotado, participante ativo, encontro iniciado, direções inválidas e imutabilidade.
- Os executores existentes continuam consumindo `standard`, `move` e `free` pelo caminho anterior.

## Verification

- `FOCUSED:` 4 arquivos, 59 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 81 arquivos, 527 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída localmente no commit de implementação `7c11298`; o commit documental será publicado somente em `origin/release/general`.
- `origin/main` deve permanecer intocada.
