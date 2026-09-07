# Design: orçamento declarativo de Minion e Sidekick

## Contexto

O PDF inglês separa entidades controladas de Equipment: constructs são
personagens completos, adquiridos por Minions/Sidekick ou criados por Summon
(Cap. 7, pp. 231–232). O catálogo já possuía `capanga`, mas o resumo era
genérico, havia um limite fixo não confirmado pelo livro e não existia a
vantagem Sidekick.

## Decisão

Manter `capanga` como o ID compatível da vantagem Minion e adicionar `sidekick`
ao catálogo oficial. Expor uma função pura que calcula o orçamento de pontos de
poder por graduação:

- Minion/Capanga: `rank × 15` pontos;
- Sidekick: `rank × 5` pontos.

O retorno identifica a vantagem, a categoria da entidade, o multiplicador e o
orçamento total. A validação de graduações continua no contrato de vantagens;
esta função só aceita graduações inteiras positivas.

## Invariantes

- Ambas as vantagens são Gerais, graduadas e custam 1 ponto de poder por rank.
- Capanga não recebe um `maxRanks` fixo: o PDF remete aos limites de Power
  Level, que ainda não têm boundary de entidade no motor.
- Sidekick tem orçamento menor que o personagem proprietário, é NPC e não é
  tratado como Minion; essas políticas são documentação, não campos executáveis
  nesta fatia.
- O orçamento é aritmética pura; não cria, salva, controla ou substitui uma
  ficha de entidade.

## Fora de escopo

- Perfil completo de construto, atributos ausentes, imunidade a Fortitude,
  Toughness, reparo e poderes.
- Relação owner/controlled-by, autoridade do mestre, autonomia, iniciativa e
  ações de encontro.
- Summon sustentado, duração, Controlled/Active/Heroic, múltiplos minions e
  migração de personagens existentes.

## Fonte primária

- PDF inglês, Cap. 5, p. 139: Minion, `15 × rank`, substituição entre
  aventuras e ausência de Hero Points.
- PDF inglês, Cap. 5, p. 140: Sidekick, `5 × rank`, personagem independente,
  NPC sob decisão final do GM e distinto de Minion.
- PDF inglês, Cap. 6, pp. 180–181: Summon é outro caminho, com minion criado
  por `15 × effect rank`; não é mesclado ao orçamento de vantagem aqui.
