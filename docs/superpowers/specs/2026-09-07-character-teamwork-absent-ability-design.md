# Design: Character Teamwork — Absent Ability

## Contexto

O adaptador de personagem `resolveCharacterTeamworkCheck` transforma o líder e
os ajudantes em um `resolveTeamworkCheck` genérico. Hoje ele rola todos os
participantes sem consultar a ausência explícita da habilidade exigida.

## Fonte normativa

- PDF inglês, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, p. 16:
  o líder faz o check normalmente; cada ajudante faz o mesmo tipo de check
  contra CD 10; graus de sucesso e falha dos ajudantes são somados; um grau de
  sucesso dá `+2`, três ou mais dão `+5`, uma falha não modifica e duas ou mais
  impõem `-2`.
- PDF inglês, Cap. 3, p. 109: uma habilidade ausente falha automaticamente
  qualquer check que a requeira.
- Cap. 1, p. 15: graus dependem da diferença numérica entre resultado e CD.

## Decisão

Adicionar `resolveCharacterTeamworkCheckOutcome` sem alterar o resolver
legado:

- antes de qualquer rolagem, consultar a habilidade canônica de líder e
  ajudantes usando o helper compartilhado de Absent Ability;
- sem ausências, retornar `kind: "resolved"` com o resultado legado completo;
- com uma ou mais ausências, retornar `kind: "automatic-failure"` com a
  relação estável de falhas por papel/índice, explicação e request original;
- não rolar participantes elegíveis quando o conjunto contém uma ausência, não
  construir `ResolutionResult` e não criar grau sintético;
- `automatic-failure` descreve os checks dos participantes que falharam, não
  inventa o resultado agregado da equipe. O agregado permanece explicitamente
  pendente de uma política de graus para falha automática.

## Limites

O resolver genérico e o adaptador legado permanecem compatíveis. A correção
separada do cálculo de `-2` para duas ou mais falhas numéricas de ajudantes não
faz parte desta fatia; ela deve ser tratada com testes próprios contra o PDF.

## Critérios de aceitação

1. Líder ausente retorna falha identificada como `leader` sem chamar o roller.
2. Ajudante ausente retorna falha identificada como `helper` e seu índice sem
   chamar o roller.
3. Múltiplas ausências preservam a ordem líder/ajudantes e cada detalhe.
4. Nenhuma ausência delega ao resolver atual, preservando bônus e checks.
5. O barrel público exporta função e tipo; request e sessão permanecem
   imutáveis.
