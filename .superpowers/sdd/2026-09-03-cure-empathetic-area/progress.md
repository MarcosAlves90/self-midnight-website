# SDD Progress — Cura Empática em Área

**Data:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-empathetic-area-design.md`  
**Plano:** `docs/superpowers/plans/2026-09-03-cure-empathetic-area.md`  
**Status:** implementação funcional concluída; publicação da documentação pendente

## Decisão implementada

`executePowerCureArea` aceita a combinação `Área + Empático`. A operação
continua fazendo uma única rolagem, consumindo uma ação e aplicando o grau
resultante de forma independente a cada alvo. Ao final das recuperações, as
condições de Dano efetivamente removidas de cada alvo diferente do ator são
copiadas para o curador pela mesma transição já usada na Cura unitária.

Auto-Cura não gera cópia adicional. A fadiga removida por Energizante continua
na trilha específica de Energizante e não é duplicada pelo Empático. As
combinações com Ressurreição e Estabilizar continuam explicitamente fora do
contrato de Área.

## Evidência TDD

- GREEN: 16 testes focados passaram nos conjuntos de Área e Empático.
- Regressão: 118 arquivos e 770 testes passaram.
- A cobertura inclui múltiplos alvos, Auto-Cura, IDs novos das cópias,
  condições não recuperáveis e a preservação das condições existentes do ator.

## Invariantes verificadas

- Cada alvo recebe no máximo o grau da rolagem compartilhada.
- Somente condições recuperadas de outros alvos são transferidas ao ator.
- Condições que não podem ser recuperadas não geram backlash.
- Cada condição transferida recebe ID novo, pertence ao ator e preserva seus
  dados relevantes.
- Falhas não alteram alvos nem aplicam backlash.
- Estado, encontro, poder e request de entrada permanecem imutáveis.

## Gate de verificação

- `npm test -- --run`: passou — 118/118 arquivos, 770/770 testes.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 avisos preexistentes de
  `import/no-anonymous-default-export`.
- Prettier direcionado: passou para os arquivos da fatia.
- `npm run build`: passou; 18 páginas estáticas geradas.
- `git diff --check`: passou após remover whitespace acidental da especificação.
- O build segue executável sem Firebase configurado.

## Publicação

- Commit funcional: `8a7f2b1` (`feat(power-uses): support empathetic area Cure`).
- Commit de documentação: será registrado após a atualização do vault e do
  ledger.
- Branch: `release/general`.
- `origin/main` permanece em `3a1390c992f8b44f0ef260e345c28302bc596123`.

## Próximas lacunas

- Aplicação de doença/veneno, CDs, efeitos, graus e progressão.
- Restaurador, Afeta Objetos, Persistente e Temporário, condicionados aos
  contratos de características, objetos, condições incuráveis e expiração.
