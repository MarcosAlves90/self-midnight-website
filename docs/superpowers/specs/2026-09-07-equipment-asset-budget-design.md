# Design — contrato de ativos de equipamento

## Contexto

O PDF inglês do Mutants & Masterminds Deluxe Hero's Handbook separa
dispositivos de equipamento comum. Dispositivos são poderes externos ligados a
um objeto e continuam custando pontos de poder; equipamento comum é comprado
com pontos concedidos pela vantagem Equipment, na proporção de 5 pontos de
equipamento por graduação. O livro também diz que equipamento pode ser perdido
ou danificado, mas esse ciclo de cena não será inventado nesta fatia.

Fonte primária: PDF inglês fornecido pelo usuário, Cap. 7, pp. 209 e 213–214
(texto local do PDF: seções `Devices`, `Equipment Cost` e `Damaging Equipment`).

## Objetivo

Criar um contrato de ativo que possa ser persistido e exportado, diferencie
`equipment` de `device` e permita validar o orçamento de equipamento sem
misturar pontos de equipamento com pontos de poder.

## Contrato

```text
CharacterAsset
  id: string
  name: string
  kind: "equipment" | "device"
  pointCost: non-negative integer
  descriptors?: non-empty unique list
  notes?: string
  linkedPowerIds?: non-empty unique list (required for device)
```

Invariantes:

- `equipment` não aceita `linkedPowerIds` e consome a reserva de equipamento.
- `device` exige ao menos um `linkedPowerId`; o vínculo precisa existir em
  `CharacterBudgetInput.powers`.
- IDs e nomes não podem ser vazios; custos são inteiros não negativos.
- Ativos não podem repetir IDs.
- `assets` é opcional em `CharacterDocument` e em `PortableCharacter`; a
  ausência preserva exatamente o comportamento legado.

## Ledger

`calculateEquipmentPointBreakdown` deriva:

- `allowance = ranks(Equipamento) * 5`;
- `spent = soma dos custos de assets kind=equipment`;
- `remaining = allowance - spent`.

O validador agregado adiciona uma violação de erro quando `remaining < 0` e
uma violação `not-evaluable` quando um dispositivo referencia um poder
inexistente. O custo do dispositivo já é representado pelo poder vinculado e
não entra novamente no orçamento de pontos de poder nesta fatia.

## Compatibilidade e limites

- Não alterar documentos sem `assets`.
- Não criar estados de dano, disponibilidade, munição, reparo, posse
  compartilhada, veículos, quartéis ou construtos.
- Não criar uma rota ou UI sem caller real; o contrato fica pronto para o
  intercâmbio e para a próxima fatia de inventário.

## Critérios de aceite

- RED cobre invariantes, cálculo de 5 pontos por graduação, excesso de reserva,
  referência de dispositivo e ausência legada.
- GREEN cobre tipos, barrel público, validador agregado, mapper Firestore e
  pack portátil.
- Suíte completa, typecheck, lint, build, Prettier e `git diff --check`
  passam.
