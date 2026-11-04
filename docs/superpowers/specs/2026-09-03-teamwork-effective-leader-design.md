# Resultado do líder com auxílio — Design

## Objetivo

Aplicar explicitamente o bônus total dos ajudantes ao teste já rolado pelo
líder, preservando o resultado bruto e sem consumir uma nova rolagem.

## Escopo

- manter `leader` como o resultado sem auxílio;
- produzir `effectiveLeader` com o mesmo d20 e o bônus total nomeado;
- recalcular total, margem, grau, outcome e explicação pelo núcleo comum;
- deixar o total de auxílio e os resultados dos ajudantes auditáveis.

## Fora de escopo

- rolar novamente o líder ou qualquer ajudante;
- escolher se a ajuda é permitida ou limitar participantes;
- aplicar consequências, persistir evento ou alterar ficha/sessão.

## Invariantes

- `effectiveLeader.request.d20` é igual ao d20 do líder bruto;
- nenhum roller adicional é consultado;
- bônus total zero preserva o resultado bruto;
- o bônus aplicado é exatamente a soma dos bônus individuais;
- request e resultados anteriores não são mutados.
