# Design — outcome de Absent Ability em modos fixos de skill check

## Objetivo

Fazer os adaptadores de skill check de personagem para `routine`, `choose-one`
e `choose-twenty` reconhecerem a ausência explícita da habilidade requerida e
retornarem falha automática sem fabricar um resultado de d20, preservando os
callers legados e as fórmulas já existentes dos modos.

## Autoridade normativa

- O PDF inglês de *Mutants & Masterminds Deluxe Hero's Handbook*, Capítulo 1,
  p. 13, descreve `Routine Checks`: em circunstâncias rotineiras o resultado
  é calculado como se o dado mostrasse 10, eliminando a rolagem.
- O mesmo PDF, Capítulo 3, p. 109, estabelece que uma criatura sem uma
  habilidade falha automaticamente qualquer check que requeira essa habilidade.
- O PDF não é usado nesta fatia para redefinir as regras de produto de
  `choose-one` ou `choose-twenty`; seus comportamentos atuais permanecem
  contratos locais e só recebem o mesmo preflight normativo de ausência.

## Contrato

Adicionar `resolveCharacterFixedSkillCheckOutcome(request, mode)` como helper
interno do módulo de adaptadores e três entradas públicas:

- `resolveCharacterRoutineSkillCheckOutcome(request)`;
- `resolveCharacterChooseOneSkillCheckOutcome(request)`;
- `resolveCharacterChooseTwentySkillCheckOutcome(request)`.

Todas retornam `CharacterFixedSkillCheckOutcome`:

- `resolved`: `{ kind: "resolved", result }`, em que `result` conserva o
  resultado tipado do modo escolhido;
- `automatic-failure`: `{ kind: "automatic-failure", request, skill, mode,
  requiredAbilityId, outcome: "failure", explanation }`, sem `ResolutionResult`
  e sem d20.

O preflight reutiliza o request de skill já construído e a consulta de sessão
existente. Ele só dispara para `absentAbilities` explícito do participante;
rank, `Debilitated`, metadata ausente e participante diferente permanecem
elegíveis para a resolução normal. Em falha automática, o preflight ocorre
antes de validações específicas de `choose-one`, pois a regra normativa já
encerra o check.

## Invariantes e limites

- `resolveCharacterRoutineSkillCheck`, `resolveCharacterChooseOneSkillCheck` e
  `resolveCharacterChooseTwentySkillCheck` não mudam de assinatura nem de
  retorno.
- Um modo disponível continua produzindo exatamente o resultado legado,
  inclusive d20 sintético 10/1/20 e validação de `choose-one`.
- A entrada pública de outcome não muta request ou sessão.
- Não integrar nesta fatia mastery, teamwork, opposed/comparative, saves,
  ataques, UI ou Firebase.

## Critérios de aceitação

1. Cada um dos três modos retorna `automatic-failure` para uma perícia cuja
   habilidade esteja explicitamente ausente.
2. A falha informa `mode` e `requiredAbilityId`, mas não contém resolução ou
   d20 fabricado.
3. Cada modo disponível preserva o resultado anterior.
4. `choose-one` ausente falha automaticamente mesmo quando o bônus também
   seria insuficiente para sua regra local.
5. Requests e sessões permanecem imutáveis e os exports públicos funcionam.

## Teste e validação

O ciclo TDD cobre cada modo ausente, caminho disponível, precedência em
`choose-one`, imutabilidade e barrel público. Depois do foco, serão executadas
as regressões de `skill-resolution`/`session-state`, suíte integral,
typecheck, lint, Prettier, build e `git diff --check`.
