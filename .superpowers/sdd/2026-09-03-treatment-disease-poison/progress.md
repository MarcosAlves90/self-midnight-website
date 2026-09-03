# SDD Progress — Tratamento contra Doença e Veneno

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-treatment-disease-poison-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-treatment-disease-poison.md`  
**Status:** implementação funcional concluída; publicação da documentação pendente

## Regra registrada

Tratamento concede bônus de circunstância ao próximo salvamento do paciente
contra a indisposição: +2 com um grau de sucesso e +5 com três ou mais graus.
O próprio personagem pode se tratar de doença ou veneno com penalidade de –5
(Cap. 3, p. 74; Cap. 5, p. 103). A CD do teste não é universal no trecho da
regra, portanto permanece explícita no request.

## Decisão implementada

`executeTreatmentDiseasePoison` resolve a perícia treinada `TRATAMENTO` contra
a CD fornecida, canonicaliza somente `doença` e `veneno`, e grava no alvo um
`TemporaryModifier` de uso único para o próximo salvamento compatível. O
consumo é delegado à fronteira já compartilhada por Cura, salvamentos de
Aflição e Resistência de Dano.

## Evidência TDD

- RED: a suíte nova não carregava porque o executor ainda não existia.
- GREEN: 17 testes focados passaram, incluindo o barrel público.
- Regressão: 119 arquivos e 780 testes passaram.

## Invariantes verificadas

- Um grau gera +2; três ou mais graus geram +5.
- Falha não altera a sessão nem grava modificador.
- Auto-Tratamento é permitido apenas nesta operação e aplica –5 uma vez.
- Descritores não relacionados são rejeitados; entradas equivalentes sem acento
  são canonicalizadas.
- O modificador é limitado a salvamento, possui consumo no próximo teste
  aplicável e o evento de aplicação é retornado.
- Sessão, request e estruturas aninhadas permanecem imutáveis.

## Gate de verificação

- `npm test -- --run`: passou — 119/119 arquivos, 780/780 testes.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- Prettier direcionado: passou nos arquivos novos e na especificação/plano.
- `npm run build`: passou; 18 páginas estáticas geradas.
- `git diff --check`: passou.
- O build segue executável sem Firebase configurado.

## Publicação

- Commit funcional: `b063e49` (`feat(combat): add disease poison Treatment bonus`).
- Commit de documentação: será registrado após o commit.
- Branch: `release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Próximas lacunas

- Aplicação/progressão de doença e veneno, imunidades e contágio.
- Restaurador, Afeta Objetos, Persistente e Temporário, condicionados aos
  contratos de características, objetos, duração e recuperação.
