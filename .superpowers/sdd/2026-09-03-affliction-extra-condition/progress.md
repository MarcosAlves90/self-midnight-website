# SDD ledger — Condição Extra em Aflição

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Spec: `docs/superpowers/specs/2026-09-03-affliction-extra-condition-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-affliction-extra-condition.md`
- Source: PDF primário em inglês, Cap. 6, p. 149
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Modelo de estágio e aplicação ordenada | complete |
| 2 | Derivação, validação e escopo do modificador | complete |
| 3 | Configuração da UI e normalização | complete |
| 4 | Revisão, gates, Obsidian e publicação | complete |

## TDD evidence

- RED: o teste da aplicação de condições adicionais falhou porque o estágio
  aplicava apenas `condition`; a regressão Cumulativa também revelou que somar
  todas as condições da mesma aplicação contava o grau duas vezes.
- GREEN: `applyAfflictionStage` passou a aplicar a condição principal e todas as
  adicionais, enquanto Cumulativa usa o maior estágio relacionado.
- RED: o teste de opções da UI falhou porque o normalizador ainda não existia.
- GREEN: a configuração agora inicializa, preserva, trunca e atualiza escolhas
  adicionais sem mutar o objeto recebido.

## Implementation evidence

- `condicao-extra` é contado somente quando a instância se aplica ao efeito.
- A contagem soma a graduação efetiva das instâncias, permitindo duas
  aplicações em uma única instância de graduação 2.

## Follow-up

- `4c44cd1` centralizou a contagem de aplicações por graduação e escopo; isso
  corrige a mesma interpretação para `Condição Extra` sem alterar o contrato
  dos poderes legados.
- Arrays por grau têm comprimento exato e IDs de condição determinísticos por
  execução; ausência de arrays em poderes legados usa o primeiro item do
  catálogo, enquanto arrays explícitos inválidos são rejeitados.
- A configuração do construtor é propagada pelo registro de opções até
  `AflicaoOptions`; ao remover o modificador, os campos residuais são limpos.

## Remaining validation

## Verification

- `npm test -- --run`: passou — 120 arquivos e 805 testes.
- `npm run type`: passou.
- `npm run lint`: passou — 0 erros e 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- `npm run build`: passou — 18 rotas estáticas geradas; permanece o aviso
  conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Prettier: passou nos novos helpers, specs, plano e ledger; os componentes
  legados receberam somente as linhas funcionais da integração.

## Publication

- Commit funcional: `c11dd40 feat(combat): support extra affliction conditions`.
- Notas Obsidian atualizadas em `6.1 [AI SYSTEM]` com a regra do PDF em inglês,
  cobertura, invariantes, limites e links para as notas relacionadas.
- Commit funcional: `c11dd40` — `feat(combat): support extra affliction conditions`.
- Commit documental: será criado com o ledger e a publicação remota.
- Target: `origin/release/general`; `origin/main` permanece inalterada.
