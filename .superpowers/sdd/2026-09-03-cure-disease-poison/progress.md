# SDD Progress — Bônus de Cura contra Doença e Veneno

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-disease-poison-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-cure-disease-poison.md`  
**Status:** concluído

## Decisão implementada

`executePowerCureDiseasePoison` grava no alvo um modificador temporário de
`+rank` para salvamentos contra os descritores `doença` e `veneno`. O
modificador possui consumo explícito no próximo salvamento aplicável. A
fronteira `executePowerSavingThrowWithSession` coleta o bônus antes da rolagem
e remove o modificador depois da resolução, inclusive em falha.

O escopo por descritor é comparado sem diferença de caixa ou acentuação, sem
alterar o descritor persistido. Os compositores de consequência, Aflição,
tabela e Esforço Extra que já recebem sessão reutilizam a fronteira nova. A
API legada sem sessão permanece compatível.

## Evidência TDD

- RED: testes focados falharam pela ausência da operação, do escopo e do
  consumo.
- GREEN: 9 testes da fatia passaram; o conjunto direcionado passou com 119
  testes.
- Regressão: 118 arquivos e 768 testes passaram.

## Invariantes verificadas

- Apenas salvamentos de efeitos com `doença` ou `veneno` recebem o bônus.
- O bônus é consumido uma única vez, mesmo quando o salvamento falha.
- Um descritor incompatível preserva o modificador para uso futuro.
- A concessão não rola Cura, cria um único modificador e consome uma ação e o
  limite de Cura do turno.
- Estado, encontro, poder e requests de entrada permanecem imutáveis.
- Caminhos compostos e Esforço Extra não bypassam nem duplicam o consumo.

## Gate de verificação

- `npm test`: 118/118 arquivos, 768/768 testes.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- Prettier direcionado: passou.
- `npm run build`: passou; 18 páginas estáticas geradas.
- `git diff --check`: passou.
- O build segue executável sem Firebase configurado.

## Publicação

- Commit funcional: `3ba9b6b` (`feat(power-uses): grant Cure disease poison bonus`).
- Commit de documentação: será registrado após o commit.
- Branch: `release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Próximas lacunas

- Aplicação de doença/veneno, CDs, efeitos, graus e progressão.
- Restaurador, Afeta Objetos, Persistente e Temporário, condicionados aos
  contratos de características, objetos, condições incuráveis e expiração.
