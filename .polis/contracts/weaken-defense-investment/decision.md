# Weaken em investimento comprado de defesa

## Decisão do produto Midnight

Esta fatia reconhece os IDs canônicos de defesa `aparar`, `esquiva`, `fortitude`, `resistencia` e `vontade` como traits diretos de Weaken. Para esses targets, PP perdidos reduzem somente ranks de defesa comprados; a base derivada de FOR/VIG/AGI/DES/LUT/PRO, Protection, Impervious e Defensive Roll não é atingida por esse target. A correspondência de 1 PP perdido para 1 rank comprado segue o custo publicado de 1 PP por rank de defesa, mas a projeção combinada continua documentada como decisão de produto Midnight.

## Regra operacional

- `WeakenedTrait.points` e `maximum` permanecem PP brutos. `maximum` mantém o orçamento daquele efeito, derivado do rank efetivo de Weaken.
- Para a defesa selecionada, some as perdas PP ativas de todas as fontes e projete `base - abilityRankLoss + max(0, purchasedDefenseRanks - directDefensePP)`. Preserve `invested` como o valor armazenado no personagem e `weakened` como ranks perdidos da habilidade-base.
- Ao aplicar nova perda, limite o PP real pela margem do save, rank efetivo de Weaken e investimento comprado ainda disponível após todas as fontes. Nunca grave perda além desse orçamento.
- Defesa ausente em ficha legada é tratada como investimento zero; valor negativo ou não inteiro para um target de defesa falha fechado antes de d20, ação, Aid, posture, mutação ou escrita.
- A recuperação existente permanece no ledger PP e restaura um PP ao fim do turno do alvo conforme a política atual.
- UI sugere os cinco IDs sem alterar `effectOptions.enfraquecerAlvo`, payload ou esquema de armazenamento. O API usa exclusivamente Power e ficha-alvo carregados pelo servidor.
- Esta regra vale para os fluxos de Weaken já suportados (direto, Multiattack e Split), sem criar modos ou modifiers novos.

## Fonte e fronteiras

Deluxe Hero’s Handbook (2013), pp.24, 113 e 186–187 impressas: defesa comprada custa 1 PP/rank acima da base fornecida por habilidades; skills custam 1 PP por 2 ranks totais distribuíveis; Weaken remove PP da característica e recupera PP por turno. O Handbook não especifica essa projeção de defesa dentro do modelo persistido do Midnight.

A decisão anterior para habilidades intrínsecas — `floor(baseRank − aggregatePP/2)` — permanece separada e não é RAW confirmada para PP ímpar. O comportamento skill 1:1 visto no código não é canonizado por esta decisão. Skills individuais e powers continuam fora deste contrato: o primeiro tem budget agregado sem rateio publicado para `skillId`, e powers têm custos variáveis por efeito/modifiers/flat.

Pesquisa de suporte: `midnight-weaken-defense-investment-2026-10-04/research/nonability-weaken-2026-10-04/direct-trait-weaken-research.md`, SHA-256 `f665eae285280eddf4fc4476b0ef51ccd5ae8498d59eb9fda3f8cf2b1ae24bac`.
