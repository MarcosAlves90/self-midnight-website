# Design — Resistência derivada do efeito Dano

## Objetivo

Completar a primeira metade do circuito de Dano: um ataque com o efeito `dano`, quando acerta, deve gerar um teste de Resistência contra `graduação do efeito + 15`.

## Contrato

- `executePowerAttackWithDamageResistance` recebe um `PowerAttackUseRequest` e os modificadores de Resistência do alvo.
- O ataque continua sendo executado por `executePowerAttack`, incluindo sua ação e rolagem.
- Em acerto, o alvo faz `resistencia` contra uma CD rotulada `CD de Resistência` com valor `15 + rank` do perfil efetivo.
- Em erro, nenhum salvamento de Resistência é rolado e o resultado expõe `resistance: null`.
- Resistência não consome ação adicional do encontro.

## Invariantes

- Somente o efeito estável `dano` usa esta ponte.
- A rolagem de ataque ocorre uma vez; a de Resistência ocorre no máximo uma vez e somente após acerto.
- A graduação efetiva vem de `getPowerEffectProfile`, incluindo override persistido de `effectOptions.rank`.
- A ponte não aplica ainda a consequência por grau; ela retorna a resolução para o próximo estágio do motor.
- Entradas permanecem imutáveis e falhas não expõem transição parcial.

## Fora de escopo

- Penalidade cumulativa, tonto, abatido, incapacitado, moribundo e morte.
- Dano baseado em Força, Penetrante, crítico, capangas e objetos.
- Persistência, histórico, autorização e UI.
