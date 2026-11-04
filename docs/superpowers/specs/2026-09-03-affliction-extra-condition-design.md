# Design: Condição Extra em Aflição

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte primária

O [PDF primário em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 149, define que `Extra Condition` faz uma Aflição impor uma condição adicional por grau de sucesso. Uma aplicação, portanto, impõe duas condições; duas aplicações impõem três.

## Problema

O catálogo já oferecia o modificador `condicao-extra`, mas o executor só derivava uma condição por grau e a UI não permitia configurar as condições adicionais. O modificador podia ser selecionado sem produzir o comportamento descrito pela regra.

## Decisão

- Cada aplicação do modificador `condicao-extra` é representada por um item em `aflicaoGrau1Extras`, `aflicaoGrau2Extras` e `aflicaoGrau3Extras` dentro das opções do efeito `aflicao`.
- A quantidade de itens exigida é exatamente a quantidade de aplicações do modificador aplicadas ao efeito; a contagem soma a graduação das instâncias e respeita `appliesTo`.
- Quando um poder legado tem o modificador, mas ainda não possui o array de um grau, o motor materializa a primeira opção do catálogo para cada aplicação; um array presente com quantidade ou valor inválido continua sendo rejeitado.
- Cada condição adicional é validada contra o catálogo permitido para seu grau, recebe um ID derivado do prefixo da execução e é aplicada na ordem declarada.
- A condição principal continua em `stage.condition` para preservar o contrato existente; adicionais ficam em `stage.additionalConditions`.
- A UI inicializa escolhas válidas com a primeira opção de cada grau e remove configurações obsoletas quando o modificador deixa de existir.
- Em Aflição Cumulativa, condições que representam a mesma aplicação contam como um único estágio: o cálculo usa o maior `stage` relacionado, não a soma das condições.

## Invariantes

1. Poderes sem `condicao-extra` mantêm exatamente o comportamento anterior e não aceitam arrays de extras residuais.
2. Poderes com `n` instâncias exigem exatamente `n` condições adicionais por grau antes de rolar o salvamento.
3. Condições adicionais compartilham a fonte e o grau da aplicação principal para que Progressiva, Cumulativa e recuperação possam tratá-las como uma unidade.
4. A aplicação é imutável e mantém eventos de remoção seguidos pelas condições na ordem principal → adicionais.
5. Um grau cumulativo já atingido continua sendo no-op, mesmo quando sua aplicação anterior possuía múltiplas condições.

## Não objetivos

- Escolher automaticamente combinações táticas ou impedir condições repetidas.
- Alterar custo do modificador, catálogo de condições ou regras de resistência.
- Inferir configurações a partir de texto narrativo.
- Persistir histórico detalhado da escolha além das opções existentes do poder.
