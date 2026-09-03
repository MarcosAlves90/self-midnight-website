# SDD Progress — Bônus de Cura em Resistência contra Doença/Veneno

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-disease-poison-resistance-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-cure-disease-poison-resistance.md`  
**Status:** implementação funcional concluída; publicação da documentação pendente

## Problema reproduzido

`executePowerAttackWithDamageResistance` resolvia o salvamento diretamente e
coletava somente modificadores persistentes da fonte `damage-resistance`.
Consequentemente, um poder de Dano com descritor `doença` ou `veneno` não
consumia nem aplicava o bônus concedido pela Cura no próximo salvamento.

## Decisão implementada

A operação agora usa `consumeTemporaryModifiersForCheck` com o descritor do
poder antes de resolver a Resistência. O estado pós-consumo é entregue à
transição de consequências, preservando penalidades persistentes e permitindo
que o bônus seja consumido uma única vez. A resposta passou a expor `events`
com o consumo, as consequências e a verificação imediata de Moribundo em
ordem.

## Evidência TDD

- RED: 11 testes existentes passavam, enquanto 2 regressões novas falhavam
  porque o bônus não entrava na Resistência e a resposta não expunha eventos.
- GREEN: 13 testes da operação passaram após a integração.
- Regressão: 118 arquivos e 772 testes passaram.

## Invariantes verificadas

- Bônus compatível aparece no salvamento de Resistência e é removido do estado
  retornado.
- O evento de remoção do modificador é preservado na sequência de eventos.
- Descritor incompatível não consome o bônus.
- Penalidades anteriores de Resistência continuam aplicadas.
- Ataque que erra não faz salvamento nem consome o bônus.
- Inputs permanecem imutáveis e a API legada sem sessão não é alterada.

## Gate de verificação

- `npm test -- --run`: passou — 118/118 arquivos, 772/772 testes.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- Prettier direcionado: passou para os arquivos da fatia.
- `npm run build`: passou; 18 páginas estáticas geradas.
- `git diff --check`: passou.
- O build segue executável sem Firebase configurado.

## Publicação

- Commit funcional: `41b9a3a` (`fix(power-uses): consume Cure bonus in damage resistance`).
- Commit de documentação: será registrado após o commit.
- Branch: `release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Próximas lacunas

- Aplicação/progressão de doença e veneno, Tratamento específico e imunidades.
- Restaurador, Afeta Objetos, Persistente e Temporário, condicionados aos
  contratos de características, objetos, duração e recuperação.
