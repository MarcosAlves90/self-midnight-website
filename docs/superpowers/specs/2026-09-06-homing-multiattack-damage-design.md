# Homing + Multiattack + Dano

## Objetivo

Permitir retries de `Multiattack + Dano + Homing` para os misses, reaplicando o
executor unitário completo sem cobrar uma ação padrão nova nem perder o estado
de resistência, consequência, reação ou `Secondary Effect`.

## Autoridade normativa

- PDF inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  pp. 156–157: `Damage` exige um ataque seguido de resistência de Toughness e
  aplica as consequências correspondentes.
- Mesmo PDF, p. 193: `Homing` concede uma oportunidade adicional no começo do
  próximo turno, com ação livre, uma checagem por rodada e perda do lock em
  situações como ocultação, Countering ou outro alvo.
- Mesmo PDF, p. 195: `Multiattack` faz uma checagem por alvo na mesma ação
  padrão; falhar contra um alvo não impede os demais.

O livro define os subsistemas separadamente. Fila agregada, seleção de um alvo
por turno e orçamento global são inferências explícitas da plataforma,
reutilizando o contrato base já existente.

## Evidência do código antes da fatia

- `executePowerAttackWithDamageResistance` já cria `PowerHomingDamageResistanceRequest`
  e `executeHomingPowerAttackWithDamageResistance` reaplica ataque,
  resistência e consequências em ação livre.
- `executePowerMultiattackWithDamageResistance` já encadeia resistência,
  Impervious/Penetrating, eventos, Moribund e `Secondary` por alvo, mas rejeita
  `teleguiado` na validação.
- A fila base `PowerHomingMultiTargetAttackRequest` já preserva misses e
  orçamento global, porém não carrega a consequência especializada.

## Contrato

Criar `PowerHomingMultiTargetDamageResistanceRequest` com requests completos de
Dano, `attemptsRemaining` e `nextTurnKey`. Cada entrada preserva modifiers de
Multiattack efetivos, target character, `criticalEffect` e os dados necessários
para a resolução de resistência.

O executor especializado deve:

1. validar requests, ator, alvo único, lock, turno e aplicações configuradas;
2. transformar somente a ação do retry em `free`;
3. reutilizar `executePowerAttackWithDamageResistance`, incluindo
   Toughness/Impervious/Penetrating, eventos, Moribund, reações e Secondary;
4. consumir uma tentativa global;
5. remover o alvo após hit do ataque e manter a entrada após miss ordinário;
6. retornar sessão, encontro e fila restante.

Sem Homing, o comportamento existente deve permanecer igual. Split + Dano,
Aflição multi-alvo, scheduler, persistência/replay, autorização e UI ficam fora.

## Invariantes

- Uma ação padrão e uma checagem independente por alvo no Multiattack inicial.
- Uma checagem livre por turno no retry, com orçamento limitado pelas
  aplicações de Homing.
- Resistance/Consequences continuam por alvo; não há compartilhamento de
  dano, reação ou estado entre entradas.
- Um miss não consome a entrada; um hit encerra apenas aquele alvo.

## Validação

RED/GREEN focado no wrapper, fila, retry hit, miss ordinário, sessão/eventos,
barrel público e regressão completa; typecheck, lint, Prettier, build e diff
check antes da publicação.

## Links

- [[_Pesquisa - Homing]]
- [[_Pesquisa - Homing Multiattack Split]]
- [[_Pesquisa - Homing Split Weaken]]
- [[_Pesquisa - Multiattack Damage]]
- [[_Pesquisa - Multiattack Secondary Effect]]
