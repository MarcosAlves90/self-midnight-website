# SDD ledger — character teamwork

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Participante compartilhado e adaptador | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- `CharacterSkillParticipantRequest` é compartilhado pelo adaptador contextual, evitando duplicar a forma de uma ficha participante.
- O adaptador recebe participantes já selecionados e um target do líder; não carrega repositório nem escolhe política narrativa.
- O núcleo genérico continua responsável por rolagens, CD 10 e cálculo de bônus.

## Evidence

- Cada participante é projetado por `getCharacterSkillCheckModifiers` antes da primeira rolagem.
- `actorId` e `skillId` são preservados no resultado do líder e dos ajudantes.
- Entradas de treinamento, atributos e circunstâncias inválidas falham antes de rolar; nenhuma entrada é mutada.

## Gaps

- Seleção na UI, limite contextual, aplicação do bônus ao teste final, sessão, consequências, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 5 arquivos, 34 testes aprovados.
- `FULL:` `npm test -- --run` — 72 arquivos, 457 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
