# Design — benefício de bônus por esforço extra

## Objetivo

Representar o benefício `bonus` do esforço extra como uma transformação explícita de modificador para uma única resolução, com o consumo de esforço extra registrado no `SessionState`.

## Fonte normativa

- Mutantes & Malfeitores 3ª edição, Capítulo 1, seção “Esforço Extra”, p. 19: o benefício concede +2 circunstancial, eleva +2 para +5, remove penalidade −2 ou reduz penalidade −5 para −2.

## Contrato

- `executeExtraEffortBonus(session, request)` valida participante, turno, tipo de teste e modo.
- A operação retorna um `CheckModifier` com a diferença aplicável ao teste e uma nova sessão com fadiga pendente.
- `circumstance` retorna `+2`.
- `increase-bonus` aceita somente `currentValue: 2` e retorna `+3`, para que o bônus existente termine em `+5`.
- `reduce-penalty` aceita somente `currentValue: -2 | -5` e retorna `+2 | +3`, respectivamente.

## Invariantes

- O esforço extra é usado no máximo uma vez por `turnKey`.
- A operação não persiste o modificador no estado; o consumidor deve anexar o retorno à resolução que está sendo feita.
- Falha de validação não chama nem altera qualquer estado observável.
- O estado de entrada permanece imutável.

## Fora de escopo

- Resolver o teste automaticamente.
- Alterar modificadores existentes por rótulo.
- Transformar o benefício em bônus persistente, de cena ou de rodada.
- Integrar ainda com ações de ataque, salvamento ou perícia; isso será uma fatia posterior.
