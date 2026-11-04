# SDD — Inventário de ficha com Equipment/Device

## Objetivo

Tornar o contrato `CharacterAsset` utilizável na ficha: permitir criar, editar
e remover equipamento/dispositivo, exibir o orçamento de Equipment e persistir
as alterações pelo mesmo autosave da ficha.

## Fonte normativa

- PDF inglês _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 7, p. 209:
  Devices são poderes externos com Removable e custo de pontos de poder.
- Cap. 7, pp. 213–214: Equipment tem custo por item pago pela vantagem
  Equipment; on-hand, dano, perda e reposição pertencem a um ciclo posterior.

## Decisões

- A UI manipula somente `CharacterAsset[]`; cálculo e invariantes continuam em
  `src/modules/character-assets` e `validateCharacterBuild`.
- `equipment` mostra e consome o ledger `equipmentBudget`; `device` exige pelo
  menos um poder selecionado, mas seu custo de pontos de poder permanece em
  `powers`.
- `assets` entra no `CharacterSheetContext` como seção própria, com fingerprint,
  merge por seção e `updateAssets`, para aproveitar autosave/conflitos já
  existentes.
- A rota `/dashboard/personagem/inventario/[id]` reutiliza o loader de seleção
  do dashboard e o provider de ficha; não cria endpoint nem estado remoto novo.
- O formulário não modela on-hand, perda, dano, munição, reparo, transferência,
  arma/armadura operacional, veículos, bases ou construtos.

## Critérios de aceite

- Personagem selecionado abre Inventário sem perder a sidebar/provider.
- Usuário cria equipamento e vê seu custo refletido no ledger.
- Usuário cria dispositivo somente com poder(es) existentes e vê os vínculos.
- Usuário edita e remove assets; cada operação usa autosave e preserva o
  restante da ficha.
- Ficha legada sem `assets` abre com lista vazia e passa a persistir somente
  quando o usuário alterar a seção.
- Testes cobrem helpers de formulário, provider/fingerprint e roteamento;
  regressão, typecheck, lint, build, Prettier e diff check passam.
