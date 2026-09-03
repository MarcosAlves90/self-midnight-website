# SDD Progress — Cura com Alcance de Percepção

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-perception-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-cure-perception.md`  
**Status:** concluído

## Decisão implementada

`executePowerCureAtPerception` é uma fronteira dedicada para Cura com alcance
efetivo `percepcao`. O request exige a evidência explícita
`{ kind: "perception", targetPerceived: true }` e delega à resolução unitária de
Cura sem ataque de toque.

## Evidência TDD

- RED: o teste focado falhou porque a operação e seu export público ainda não
  existiam.
- GREEN: cinco testes cobrem cura percebida, alcance inválido, evidência falsa,
  trava por turno e imutabilidade; o barrel público também foi verificado.
- Regressão: 115 arquivos e 750 testes passaram.

## Invariantes verificadas

- Alcance diferente de `percepcao` e alvo não percebido falham antes do roller.
- Não há ataque de toque, rolagem intermediária ou ação adicional.
- A Cura continua consumindo no máximo uma ação e respeita uma utilização por
  turno.
- A execução preserva inputs imutáveis e reutiliza as transições existentes de
  Dano, Energizante e condições.
- O domínio não deduz visão, sensores, cobertura, linha de efeito, distância ou
  autorização.
- Área, Ressurreição, Estabilizar, Empático e Persistente permanecem fora desta
  operação unitária.

## Gate de verificação

- `npm test`: passou — 115 arquivos / 750 testes.
- `npm run type`: passou.
- `npm run lint`: passou com 0 erros e 4 warnings preexistentes em scripts de
  tooling.
- Prettier direcionado: passou nos arquivos da fatia.
- `npm run build`: passou; build local sem Firebase configurado, com 18 páginas
  estáticas e apenas o aviso conhecido de Edge Runtime.
- `git diff --check`: passou.

## Publicação

- Implementação: commit `5eb010a` — `feat(power-uses): support Perception-range Cure`.
- Documentação/ledger: será registrado no commit documental desta fatia.
- Destino: `release/general`; `origin/main` permanece em `3a1390c`.

## Gaps preservados

Visão e sensores concretos, geometria, distância numérica, cobertura, linha de
efeito, autorização, combinações especiais, histórico, persistência,
sincronização, replay e UI continuam pendentes.
