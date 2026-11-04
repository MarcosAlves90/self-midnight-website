# Design: bloqueio de Esforço Extra para criaturas sem Stamina

## Problema

O PDF inglês afirma que criaturas sem Stamina não podem exercer Esforço Extra
(Cap. 3, p. 109), enquanto a regra geral de Esforço Extra define o benefício e
seu custo (Cap. 1, p. 19). O perfil de Construct já exige `noStamina: true`, mas
esse fato ainda não chegava ao `SessionState`, e o executor compartilhado não
impedia o gasto antes do evento.

## Decisão

- Projetar `noStamina` do perfil de Construct como ausência canônica de `VIG`
  junto das demais habilidades ausentes no registro de sessão.
- Manter a projeção central de semântica como fonte única dos IDs ausentes;
  controles de Construct passam a carregar o mesmo conjunto completo.
- Fazer `executeExtraEffortBonus` rejeitar qualquer participante com `VIG`
  ausente antes de emitir `use-extra-effort`.
- Aplicar a guarda a todos os benefícios que reutilizam esse executor, sem
  alterar checks, d20 ou a representação de outcomes nesta fatia.

## Invariantes

1. Construct automaton e Construct immobile-intellect carregam `VIG` ausente.
2. Ausência de `VIG` impede Esforço Extra sem mutar o estado.
3. Ausência de outra habilidade, Debilitated ou rank baixo não cria esse
   bloqueio.
4. Participantes legados sem `VIG` ausente preservam o comportamento atual.

## Fora de escopo

- Fortitude, dano de objetos, imunidades completas e recuperação de dano;
- falha automática de cada caller de Skill, que será uma fatia posterior;
- UI, journal, persistência remota, Firebase e ficha completa de exemplo;
- qualquer nova regra derivada apenas de uma descrição de Construct.

## Validação

- RED: Construct registrado não carrega `VIG` e o bônus ainda é consumido;
  ausência de Stamina deve falhar antes da mutação.
- GREEN: reutilizar `ConstructAbilitySemantics` e guardar o boundary central de
  Esforço Extra.
- Regressão: constructs, command turn, extra-effort e suíte completa.
