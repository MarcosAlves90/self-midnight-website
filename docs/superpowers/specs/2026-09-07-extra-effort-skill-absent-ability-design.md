# Esforço Extra em perícias: Absent Ability

## Fonte primária

- PDF inglês, Cap. 1, p. 19: Esforço Extra é declarado como ação livre, é
  limitado a uma vez por turno e o benefício `Bonus` altera um único check
  (`+2`, `+5`, neutralização de `-2` ou redução de `-5` para `-2`).
- PDF inglês, Cap. 3, p. 109: uma criatura sem uma habilidade falha
  automaticamente qualquer check que a exija.
- PDF inglês, Cap. 5, p. 133: `Skill Mastery` permite checks de rotina com
  uma perícia sob quaisquer condições; o check de rotina continua sujeito às
  regras gerais de check.

## Evidência no código atual

- `executeExtraEffortSkill` consome o bônus pelo executor comum, mas chama o
  resolver legado sem `session` e `participantId`; portanto uma perícia ligada
  a uma habilidade ausente ainda rola d20.
- `executeExtraEffortSkillMastery` compõe o bônus, mas também chama o resolver
  legado sem a sessão; portanto retorna rotina `d20 = 10` mesmo quando a
  habilidade requerida está ausente.
- O wrapper `resolveCharacterSkillCheckOutcome` já identifica a habilidade
  ausente sem rolar, e `resolveCharacterSkillMasteryCheckOutcome` faz a mesma
  verificação depois de validar se a perícia está dominada.

## Gap e objetivo

Fazer os dois callers simples de perícia consumirem os wrappers de outcome,
encaminhando a sessão resultante do uso de Esforço Extra e o participante que
declarou o benefício. O motor deve distinguir sucesso/resolução de falha
automática sem exigir que cada caller replique a regra de `Absent Ability`.

## Decisão de fronteira

- Incluído: `executeExtraEffortSkill`, `executeExtraEffortSkillMastery`, seus
  tipos públicos e testes de composição/exportação.
- Mantido para fatias posteriores: Esforço Extra em perícia oposta e
  `Teamwork`, salvamentos, ataques, poderes, UI, journal e persistência.
- Não há ficha completa de exemplo nesta fatia. Os testes usam um participante
  mínimo com `INT` ausente apenas para provar a regra.

## Invariantes observáveis

1. Com `INT` ausente, `Skill` retorna `automatic-failure`, informa `INT`, não
   chama o roller e não fabrica resultado de check.
2. Com `INT` ausente, `Skill Mastery` retorna `automatic-failure`, informa
   `INT` e não retorna a rotina `d20 = 10`.
3. O evento de Esforço Extra continua sendo produzido antes do check, porque a
   declaração do benefício é válida para uma criatura com Stamina; o resultado
   deve expor a sessão com o uso consumido e a fadiga pendente.
4. Um participante elegível preserva exatamente os modifiers, o resultado e a
   semântica de custo já existentes.
5. A request recebida permanece imutável.
6. A validação de `Skill Mastery` continua ocorrendo antes do preflight de
   habilidade ausente; uma perícia não dominada não passa a ser aceita.

## Critérios de aceitação

- Os dois executores retornam `CharacterSkillCheckOutcome` ou
  `CharacterSkillMasteryCheckOutcome` em vez de um resultado sempre resolvido.
- Há testes RED/GREEN para os dois caminhos com `INT` ausente e regressão para
  os caminhos elegíveis.
- Foco de `extra-effort-uses`, testes relacionados de `skill-resolution`, suíte
  completa, typecheck, lint, build, Prettier e diff check passam.
- Obsidian registra fonte, inferência sobre consumo, contrato, testes,
  limitações e próximo caller sem afirmar completude do motor.

## Incerteza registrada

O PDF descreve a declaração do Esforço Extra e o custo de fadiga, mas não
descreve uma operação de rollback quando o check beneficiado falha
automaticamente. Preserva-se o contrato existente do projeto: o benefício é
consumido quando declarado e somente uma exceção operacional do roller impede
que a sessão resultante seja exposta.
