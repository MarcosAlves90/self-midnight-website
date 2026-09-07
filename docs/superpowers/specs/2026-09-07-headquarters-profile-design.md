# Design: ficha reduzida de quartel-general

## Contexto

O PDF inglês trata o quartel-general como um ativo de Equipment com dois
traços principais — `Size` e `Toughness` — e uma lista de `Features` (Cap. 7,
pp. 226–230). O site ainda guarda apenas `IdentityData.baseOfOperations` como
texto e não possui um perfil estruturado para a base.

## Decisão

Adicionar `profile.kind: "headquarters"` ao perfil operacional de um asset
`equipment`, com:

- `size`: `miniscule`, `fine`, `diminutive`, `tiny`, `small`, `medium`,
  `large`, `huge`, `gargantuan`, `colossal` ou `awesome`;
- `toughness`: valor explícito, começando em 6 e avançando em incrementos de 2;
- `features`: nomes opcionais, únicos e não vazios.

O domínio expõe a tabela de custo de tamanho do livro (`Small` = 0; cada
categoria acima custa +1 e cada categoria abaixo devolve 1 ponto), mas não
recalcula `pointCost`: o orçamento do asset continua sendo o valor explícito
do contrato comum.

## Invariantes

- Profile é opcional e continua proibido em Device.
- `size` deve pertencer à tabela oficial de Structure Size Categories.
- `toughness` deve ser inteiro maior ou igual a 6 e compatível com +2 por ponto.
- `features`, quando informado, deve conter apenas nomes textuais únicos.
- O perfil documenta a base; não executa segurança, acesso, combate, dano,
  reparo, compartilhamento ou Alternate Headquarters.

## Fora de escopo

- Divisão de custo entre membros e permissões de campanha.
- Alternate Headquarters, reconstrução após destruição e estado de dano.
- Effects de Features, testes de infiltração, salas ou UI de construção.
- Migração automática do texto narrativo `baseOfOperations`.

## Fonte primária

- PDF inglês, Cap. 7, p. 226: traços, valores iniciais e custos de Size,
  Toughness e Features.
- PDF inglês, Cap. 7, pp. 226–230: categorias de tamanho, Features e regras de
  Shared/Alternate Headquarters.
