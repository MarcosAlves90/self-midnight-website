# SDD ledger — power saving difficulty

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Derivação e integração | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- A CD padrão é `10 + rank` do `PowerEffectProfile` efetivo.
- `difficulty` permanece opcional no uso de poder para compatibilidade com requests legadas que informam um override.
- Salvamento, ação, alvo e consequências continuam explícitos; descrição textual não é interpretada.

## Evidence

- Rank zero produz CD 10; rank 5 produz CD 15.
- Ausência de difficulty em `executePowerSavingThrow` usa o rank efetivo do efeito selecionado.
- Override explícito continua passando pelo resolvedor de salvamento e requests não são mutados.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/power-uses` — 8 arquivos, 49 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 80 arquivos, 509 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
