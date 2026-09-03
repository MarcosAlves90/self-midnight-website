# SDD ledger — hero point recovery downgrade

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD
- Spec: `docs/superpowers/specs/2026-09-03-hero-point-recovery-downgrade-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-hero-point-recovery-downgrade.md`

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Downgrade contextual e testes de domínio | complete |
| 2 | Regressão da API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- `exausto` permanece um alvo válido de recuperação, mas usa modo `downgraded` em vez de remoção direta.
- A conversão mantém o ID, origem, duração, estágio e componentes da instância e troca o identificador/rótulo para `fatigado`/`Fatigado`.
- O fluxo usa três eventos puros e ordenados: gasto do ponto, remoção de `exausto` e aplicação de `fatigado`.
- Recuperação direta de `tonto`, `fatigado` e `atordoado` mantém o fluxo de dois eventos e o mesmo contrato de saldo.

## Evidence

- O ciclo vermelho falhou em 4 de 8 testes: o resultado não tinha `mode` e `exausto` era rejeitado como não removível.
- O ciclo verde passou nos testes de domínio e no barrel público após a implementação.
- O estado recebido permanece inalterado; o estado derivado preserva dano/fadiga e decrementa exatamente um ponto em sucesso.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts src/modules/hero-point-uses/index.test.ts src/modules/hero-point-uses/domain/execute-hero-point-reroll.test.ts` — 3 arquivos, 21 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 81 arquivos, 523 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída localmente no commit de implementação `653507e`; o commit documental será publicado somente em `origin/release/general`.
- `origin/main` deve permanecer intocada.
