# Design: seleção de manutenção de Aflição com Concentração

## Contexto

`EncounterState.concentrationAfflictions` já persiste tokens ativos, mas um
adapter ainda precisa percorrer a lista e repetir a regra de seleção por
`nextMaintenanceTurnKey` para descobrir qual manutenção pode ser apresentada
no turno atual.

O PDF inglês, Cap. 6, p. 149, exige ação padrão do usuário em cada turno e um
novo salvamento, sem novo ataque. A seleção não pode executar essa ação nem
resolver o salvamento automaticamente.

## Objetivo

Adicionar uma consulta pura que retorne somente tokens de Aflição com
Concentração devidos em uma chave de turno explícita, validando o ledger e
entregando clones imutáveis para o adapter.

## Contrato

```ts
getDuePowerConcentrationAfflictions(
  concentrations: readonly PowerConcentrationAffliction[],
  turnKey: string,
): readonly PowerConcentrationAffliction[]
```

- A lista é validada com o contrato existente do ledger.
- `turnKey` não pode ser vazio.
- A ordem original é preservada.
- Somente `nextMaintenanceTurnKey === turnKey` é selecionado.
- O resultado é clonado; mutação do resultado não altera o estado recebido.

## Limites

- Não há rolagem, consumo de ação padrão, mudança de estágio ou evento de
  sessão/encontro.
- Não há inferência de turno, participante ativo, relógio ou autorização.
- Não seleciona tokens de Weaken ou Nulificar.
