# SDD Progress — Cura à Distância

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-at-distance-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-cure-at-distance.md`  
**Status:** concluído

## Decisão implementada

`executePowerCureAtDistance` compõe o ataque de toque com a Cura unitária
existente. O request exige um perfil efetivo de Cura com alcance `distancia` e
um toque explícito: `attack`, com defesa/modificadores, ou `automatic` com a
razão literal `cooperative-immobile`.

No acerto, o motor resolve o ataque e a Cura dentro de uma única ação de
encontro. No erro, consome e registra a utilização de Cura, mas não rola Cura e
não altera o alvo. A decisão automática ignora somente o toque e mantém a
resolução normal da Cura.

## Evidência TDD

- RED: o teste focado falhou porque `executePowerCureAtDistance` ainda não era
  exposto pela fronteira pública.
- GREEN: cinco testes cobrem acerto, erro sem segunda rolagem, toque automático,
  validação de alcance e limite de uma Cura por turno.
- Regressão: 114 arquivos e 744 testes passaram.

## Invariantes verificadas

- Perfil inadequado, combinação não suportada e segunda Cura no turno falham
  antes do primeiro roller.
- A composição não consome uma ação de ataque adicional.
- Erro no toque não aplica Cura nem altera a sessão.
- Inputs e estado retornado permanecem imutáveis.
- O domínio não inventa distância, geometria, cobertura, linha de efeito,
  autorização ou cooperação; o modo automático precisa ser informado.

## Gate de verificação

- `npm test`: passou — 114 arquivos / 744 testes.
- `npm run type`: passou.
- `npm run lint`: passou com 0 erros e 4 warnings preexistentes em scripts de
  tooling.
- Prettier direcionado: passou nos arquivos da fatia.
- `npm run build`: passou; build local sem Firebase configurado, com 18 páginas
  estáticas e apenas o aviso conhecido de Edge Runtime.
- `git diff --check`: passou.

## Publicação

- Implementação: commit `058993b` — `feat(power-uses): support ranged Cure touch`.
- Documentação/ledger: será registrado no commit documental desta fatia.
- Destino: `release/general`; `origin/main` permanece em `3a1390c`.

## Gaps preservados

Percepção, seleção espacial, distância numérica, cobertura, linha de efeito,
alvo indefeso, Área combinada, Ressurreição, Estabilizar, autorização,
histórico, persistência/sincronização, replay e UI continuam fora desta fatia.
