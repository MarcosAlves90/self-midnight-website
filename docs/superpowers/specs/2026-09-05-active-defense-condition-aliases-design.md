# Especificação — Aliases de condições de defesa ativa

## Objetivo

Fazer com que o runtime reconheça os identificadores originais do livro em
inglês para `Vulnerable` e `Defenseless`, preservando os identificadores
localizados já persistidos e o comportamento atual das projeções de defesa.

## Fonte normativa

O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, p. 17, define:

- `Vulnerable`: metade das defesas ativas, arredondando o valor final para
  cima;
- `Defenseless`: bônus de defesa ativa iguais a zero;
- `Defenseless` prevalece sobre `Vulnerable` quando ambas as condições estão
  presentes.

Os efeitos de ataque contra um alvo indefeso já são representados por
`AttackTarget.defenseless`; esta fatia trata somente da identificação da
condição persistida que alimenta essa projeção.

## Evidência no código

- `ConditionInstance.conditionId` é uma `string`, portanto o ledger aceita
  identificadores de regras sem uma enumeração fechada.
- `projectCharacterDefenses` reconhecia apenas `indefeso` e `vulneravel` nas
  comparações diretas.
- `createCharacterDefenseTarget` e os consumidores de Toughness reutilizam a
  condição efetiva retornada pela projeção de defesa.
- O comportamento para `bound`, `asleep`, `incapacitated` e `surprised` deve
  continuar com a mesma precedência.

## Decisão

1. Criar os catálogos `DEFENSELESS_CONDITION_IDS` e
   `VULNERABLE_CONDITION_IDS` no módulo central de implicações.
2. Expor predicados puros `isDefenselessCondition` e
   `isVulnerableCondition` pelo barrel de `session-state`.
3. Substituir as comparações literais da projeção de defesa pelos predicados.
4. Manter `indefeso` e `vulneravel` como compatibilidade legada; não migrar
   dados, renomear condições, inferir componentes ou criar condições
   derivadas.
5. Preservar `Defenseless` como ramo de precedência superior a `Vulnerable`.

## Fora de escopo

- Alias localizado adicional não confirmado pelo contrato atual;
- alteração dos produtores de condições da UI ou de Aflição;
- rotina/crítico, já cobertos pela flag explícita do alvo;
- recuperação, duração, persistência, replay ou novos efeitos de sentidos;
- alteração do formato de importação/exportação.

## Critérios de aceite

- Cada catálogo reconhece o ID original e o legado correspondente.
- `vulnerable` reduz somente Aparar/Esquiva pela metade, arredondando para
  cima.
- `defenseless` zera somente Aparar/Esquiva e vence `vulnerable` em qualquer
  ordem do ledger.
- Fortitude, Resistência e Vontade permanecem inalteradas.
- IDs desconhecidos e valores não string não são reconhecidos.
- A suíte focada, typecheck, lint, build, Prettier direcionado e diff check
  passam.
