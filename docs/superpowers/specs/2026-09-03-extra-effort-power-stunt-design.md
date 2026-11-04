# Design — façanha de poder por esforço extra

## Objetivo

Representar o benefício `power-stunt` usando uma alternativa declarada no próprio poder, disponível temporariamente até o fim da cena ou até a duração do efeito.

## Fonte normativa

- Mutantes & Malfeitores 3ª edição, Capítulo 1, seção “Esforço Extra”, p. 19: a façanha concede e usa temporariamente um Efeito Alternativo; ele dura até o fim da cena ou até sua duração expirar, e efeitos permanentes não podem ser usados.

## Contrato

- `executeExtraEffortPowerStunt(session, request)` recebe o poder, o id de uma alternativa declarada e o id do efeito dessa alternativa.
- A operação retorna o `PowerEffectProfile` da alternativa e declara `expires: "end-of-scene-or-effect-duration"`.
- O uso registra `use-extra-effort` com benefício `power-stunt` e deixa fadiga pendente.

## Invariantes

- A alternativa precisa existir em `power.alternatives`; um poder arbitrário não pode ser injetado como façanha.
- O efeito permanente é rejeitado antes do consumo.
- Um `turnKey` só pode usar esforço extra uma vez.
- O poder de origem, a alternativa e o `SessionState` de entrada não são mutados.

## Fora de escopo

- Persistir a alternativa como novo poder na ficha.
- Executar automaticamente o ataque ou salvamento da alternativa.
- Implementar efeitos alternativos dinâmicos ou regras de custo.
