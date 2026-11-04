# Power Nullify Precise Design

## Objetivo

Representar o extra `Precise` de Nulificar quando `Simultaneous` pode atingir
vários efeitos, sem permitir que uma seleção parcial contorne o custo do extra.

## Autoridade e evidência

- Fonte primária: PDF em inglês fornecido pelo usuário, _Mutants & Masterminds
  Deluxe Hero's Handbook_, Capítulo 6, p. 174.
- A regra permite escolher quais efeitos são nulificados quando o poder pode
  nulificar múltiplos efeitos; o custo é flat `+1 ponto`.
- A regra anterior de `Simultaneous`, Capítulo 6, p. 173, é o caso que torna a
  seleção múltipla relevante. O livro não define um catálogo automático para o
  motor nem um formato de persistência de candidatos.

## Gap observado

`executePowerNullifySimultaneous` recebia somente a lista selecionada. Assim,
uma lista parcial era indistinguível de uma lista completa fornecida por um
adapter que não expôs todos os efeitos elegíveis.

## Decisão SDD

1. Adicionar o extra específico `preciso-nulificar`, flat `+1`, aplicável a
   `nulificar`. O extra genérico `preciso` permanece disponível para outras
   semânticas e não recebe comportamento implícito.
2. Adicionar `availableEffectIds` opcional ao request Simultaneous. Quando o
   extra específico está presente, o campo é obrigatório e `targets` pode ser
   qualquer subconjunto não vazio desses IDs.
3. Quando `availableEffectIds` é informado sem `preciso-nulificar`, exigir que
   todos os IDs disponíveis sejam selecionados. Sem esse campo, preservar o
   contrato legado de lista explícita, pois o adapter continua responsável por
   fornecer o conjunto de efeitos.
4. Validar IDs vazios, duplicados e fora do conjunto antes de ataque, rolagem,
   consumo de ação ou qualquer estado derivado.
5. Restringir a mudança à operação Simultaneous; uso singular, Broad,
   Concentration e o runtime de efeitos não ganham seleção automática nesta
   fatia.

## Invariantes

- `preciso-nulificar` só autoriza seleção parcial quando o conjunto disponível
  foi explicitamente fornecido.
- A ordem de `targets` continua determinando a ordem das oposições e do
  resultado.
- A lista disponível é apenas evidência do adapter; o domínio não descobre
  efeitos, descritores, usuários ou geometria.
- Requests legados sem `availableEffectIds` permanecem válidos.
- Entrada e encontro continuam imutáveis para o chamador.

## Critérios de aceite

- O catálogo expõe `preciso-nulificar` como extra flat de Nulificar.
- Simultaneous com Precise aceita subconjunto válido e rejeita ausência do
  conjunto disponível.
- Simultaneous sem Precise rejeita seleção parcial quando o conjunto está
  disponível e preserva requests legados sem o campo.
- IDs inválidos falham antes do roller.
- Testes RED/GREEN, regressão, typecheck, lint, build, Prettier e diff check
  passam antes da publicação.
