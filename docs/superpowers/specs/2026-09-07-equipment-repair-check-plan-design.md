# SDD — Plano de check para reparo de Equipment

## Objetivo

Transformar as regras de Technology para reparo em um plano determinístico que
o resolvedor de checks possa consumir, mantendo CD, modificadores e duração
explícitos sem executar a rolagem ou alterar o ledger de ciclo de vida.

## Fonte normativa

O PDF inglês informa que reparar um item usa Technology, reduz em `-5` a CD de
construção e em `-2` o time rank. Cada redução adicional de um rank no tempo
aceita `-5` no teste. Sem ferramentas ou equipamento apropriado, Technology
sofre `-5` em circunstâncias muito desfavoráveis (Cap. 4, p. 127). Jury-rigging
reduz a CD em mais `-5`, totalizando `-10`, e permite o teste como ação padrão
(Cap. 4, p. 128; Cap. 7, p. 213).

## Gap antes da fatia

O lifecycle aceitava somente o resultado já resolvido de Technology. O código
não tinha uma composição reutilizável para transformar a CD/base de tempo do
item em `CheckTarget`, `CheckModifier[]` e duração, o que deixava cada caller
livre para duplicar ou omitir os modificadores do livro.

## Decisão de fronteira

`createEquipmentRepairCheckPlan` será uma função pura. O caller fornece o
label, a CD e o time rank de construção do item, o modo (`normal` ou
`jury-rigged`), a disponibilidade de ferramentas e quantos ranks extras quer
acelerar. O resultado é compatível com `resolveSkillCheck`, mas não rola d20,
não resolve sucesso, não escolhe o asset e não aplica `repair-equipment`.

## Contrato

- Reparo normal: target `buildDifficulty - 5`, duração `buildTimeRank - 2`.
- Jury-rigged: target `buildDifficulty - 10`, duração `standard-action`.
- Sem ferramentas adequadas: um modifier `-5`.
- Cada rank extra de aceleração no modo normal: um modifier `-5` e `-1` no
  time rank; a ordem dos modifiers é estável.
- Aceleração adicional não se combina com jury-rigged, pois esse modo já usa
  ação padrão e não depende do time rank.

## Não objetivos

- Não rolar d20, interpretar graus, declarar sucesso ou criar evento de
  lifecycle.
- Não inventar CD/tempo do item a partir de `pointCost`; o perfil de construção
  continua responsabilidade do caller/adjudicação.
- Não adicionar UI, persistência, timer de cena ou regra específica de arma,
  armadura, veículo ou Device.

## Validação

RED deve cobrir composição normal, ferramentas, aceleração, jury-rigged,
integração com `resolveSkillCheck` e entradas inválidas. GREEN deve manter o
plano imutável, determinístico e compatível com o contrato de check existente.
