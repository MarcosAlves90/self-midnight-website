# Design — outcome de Absent Ability em Skill Mastery

## Objetivo

Integrar a regra de Absent Ability ao resolver de `Skill Mastery` de
personagem, mantendo a exigência de perícia dominada e evitando construir um
resultado sintético de rotina quando a habilidade requerida está ausente.

## Autoridade normativa

- O PDF inglês de *Mutants & Masterminds Deluxe Hero's Handbook*, Capítulo 5,
  p. 133, define `Skill Mastery` como a capacidade de fazer checks de rotina
  com uma perícia sob quaisquer condições.
- O Capítulo 3, p. 109, determina falha automática para qualquer check que
  requeira uma habilidade ausente.
- A implementação continua usando o resolver local de rotina (d20=10) apenas
  quando a perícia está dominada e a habilidade disponível.

## Contrato

Adicionar `resolveCharacterSkillMasteryCheckOutcome(request)` com
`CharacterSkillMasteryCheckOutcome`:

- `resolved`: contém o `CharacterSkillMasteryCheckResolution` legado;
- `automatic-failure`: contém request de mastery, request de skill, modo
  `skill-mastery`, ID canônico da habilidade, `outcome: failure` e explicação,
  sem `ResolutionResult` ou d20.

O wrapper valida a forma do request, constrói o request de skill, reutiliza a
validação central de skill mastery (incluindo `masteredSkillIds`) e só depois
consulta a ausência explícita da sessão. A consulta é feita antes do executor
de rotina; a função legada `resolveCharacterSkillMasteryCheck` não muda.

## Invariantes e limites

- Uma perícia não dominada continua lançando
  `skill is not mastered: <id>`, mesmo se a habilidade estiver ausente.
- `Skill Mastery` elegível continua gerando d20 sintético 10.
- Rank negativo, `Debilitated`, participante diferente e metadata ausente não
  são convertidos em ausência.
- Não integrar nesta fatia teamwork, opposed/comparative, salvamentos,
  ataques, UI ou Firebase.

## Critérios de aceitação

1. Perícia dominada + habilidade ausente retorna `automatic-failure` sem
   `check`/d20.
2. Perícia dominada + habilidade disponível retorna o resultado legado de
   `skill-mastery` com d20 10.
3. Perícia não dominada mantém o erro legado antes do preflight de ausência.
4. Request e sessão permanecem imutáveis e o wrapper é exportado no barrel.

## Teste e validação

O ciclo TDD cobre os dois caminhos, precedência da validação de domínio,
imutabilidade e API pública. Depois do foco serão executadas regressões de
`skill-resolution`/`session-state`, suíte integral, typecheck, lint, Prettier,
build e `git diff --check`.
