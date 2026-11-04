# Especificação: custo contextual de Reaction

## Contexto

O PDF primário em inglês define `Reaction` como um extra de `+1 ou +3 PP por
graduação`: o valor depende de o efeito mudar de uma ação livre ou padrão para
uma reação. O catálogo atual registra apenas `+1`, e o cálculo de domínio usa
esse valor fixo para todos os efeitos.

Fonte: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).

## Decisão

- Centralizar a resolução do custo por graduação de uma instância de modificador.
- Para o modificador `reacao`, usar `+3` quando a ação efetiva do efeito é
  `padrao` e `+1` quando é `livre`.
- Preservar `options.costPerRank` como override explícito já suportado pelo
  formato de poder.
- Manter os custos dos demais modificadores e dos modificadores fixos sem
  alteração.
- Reutilizar a mesma regra no resumo visual do construtor para não apresentar
  um valor diferente do cálculo de domínio.

## Fora de escopo

Validação de combinações proibidas com ações `movimento`, `reacao` ou
`nenhuma`; descoberta automática do gatilho; prioridade e fila de reação;
persistência, replay, autorização e UI do runtime.

## Critérios de aceite

- Reaction em efeito padrão custa três pontos por graduação.
- Reaction em efeito livre custa um ponto por graduação.
- `effectOptions.action` altera a ação usada no cálculo.
- Override explícito de custo continua prevalecendo.
- Modificadores não-Reaction mantêm o custo atual.
- O preview usa o mesmo resolvedor para seus extras e falhas.
