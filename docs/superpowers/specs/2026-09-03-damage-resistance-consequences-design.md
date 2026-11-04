# Especificação — Consequências de Resistência contra Dano

## Contexto

O motor já executa o ataque de um efeito `dano` e, quando ele acerta, resolve a Resistência contra `15 + graduação efetiva`. A resolução ainda não altera o estado temporário do alvo.

## Regra de referência

Para um salvamento de Resistência contra Dano:

- Sucesso: nenhum efeito.
- Falha em um grau: penalidade cumulativa de `-1` nos próximos salvamentos contra Dano.
- Falha em dois graus: Tonto até o fim do próximo turno e a mesma penalidade.
- Falha em três graus: Abatido e a mesma penalidade; se o alvo já estiver Abatido, aplica-se o quarto grau.
- Falha em quatro graus: Incapacitado.
- Um alvo Incapacitado que falha fica Moribundo; um alvo Moribundo que falha fica Morto.
- A penalidade e as condições de Dano duram até recuperação, exceto Tonto, que é contado em turnos.

## Contrato

Criar uma aplicação específica para a resolução de Resistência contra Dano:

```ts
applyDamageResistanceConsequences(
  state: SessionState,
  resolution: SavingThrowResolution,
  activeParticipantId: string | null,
): DamageResistanceConsequenceResult
```

O executor de poder deve:

1. coletar apenas penalidades anteriores da trilha de Dano;
2. resolver Resistência com essas penalidades e os modificadores base;
3. aplicar as consequências na sessão somente quando a Resistência falhar;
4. retornar a resolução, os eventos e o estado derivado sem mutar entradas.

## Invariantes

- Um erro de ataque não rola Resistência nem cria consequência.
- Resistência aprovada não altera a sessão.
- Cada falha acrescenta exatamente uma penalidade de `-1` à trilha de Dano.
- Penalidades de Dano não contaminam salvamentos de outros efeitos quando coletadas com filtro de origem.
- Condições substituídas são removidas antes da nova condição ser aplicada.
- A aplicação é atômica: validação ou evento inválido não publica estado parcial.
- IDs de eventos permanecem únicos e todas as entradas permanecem imutáveis.

## Fora de escopo

- Recuperação ativa, estabilização e edição manual de condições.
- Log persistido, autorização, sincronização e UI.
- Dano a objetos, ataques finais, imunidades, Resistência Impermeável e modificadores de efeito.
