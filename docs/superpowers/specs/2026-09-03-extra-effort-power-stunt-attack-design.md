# Design — façanha de poder com ataque

## Objetivo

Levar o benefício `power-stunt` a um ataque real usando uma alternativa declarada no poder, sem duplicar a resolução de ataques.

## Contrato

- `executeExtraEffortPowerStuntAttack(encounter, session, request, rollD20?)` recebe o poder raiz, a alternativa, o efeito alternativo e o uso de ataque.
- O participante do esforço deve coincidir com `use.actorId`.
- O efeito declarado no uso deve coincidir com `alternativeEffectId`.
- A alternativa resolvida substitui o poder apenas no request efetivo enviado a `executePowerAttack`.
- O retorno expõe façanha, uso, sessão e encontro derivados.

## Invariantes

- Alternativa e efeito precisam existir e o efeito não pode ser permanente.
- Ação e resolução seguem o executor de ataque existente.
- Repetição, ação indisponível e erro de roller não expõem estado parcial.
- Poderes, requests, alternativas e estados de entrada permanecem imutáveis.

## Fora de escopo

- Consequências automáticas, dano, duração persistida ou UI.
