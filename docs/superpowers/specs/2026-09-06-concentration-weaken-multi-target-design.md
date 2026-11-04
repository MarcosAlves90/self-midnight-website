# Concentration Weaken em Multiattack e Split — Especificação

## Objetivo

Fechar o gap em que os wrappers de `Multiattack` e `Split` rejeitam o extra
específico `concentracao-enfraquecer`, embora o executor unitário já marque o
`WeakenedTrait` e ofereça a manutenção de Concentration.

## Autoridade normativa

- PDF inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 147: um efeito com duração `Concentration` é mantido com uma ação padrão
  por rodada; se a ação não for tomada, o efeito termina.
- PDF inglês, Cap. 6, p. 186: `Weaken` usa Fortitude ou Will contra CD
  `10 + rank`; uma falha remove pontos até o máximo do rank e falhas sucessivas
  são cumulativas até esse máximo.
- PDF inglês, Cap. 6, pp. 195–196: `Multiattack` resolve um ataque por alvo;
  `Split` divide o efeito em ranks menores por alvo.
- O livro não descreve a composição como um contrato único. A decisão de
  publicar uma solicitação de manutenção por alvo é uma inferência controlada
  das regras gerais, não uma citação de uma regra adicional.

## Evidência do código atual

- `executePowerAttackWithWeaken` chama `resolvePowerWeakenAfterHit`, que grava
  `WeakenedTrait.concentration` quando o extra específico está presente.
- `executeConcentrationPowerWeaken` já consome uma ação padrão, faz um novo
  salvamento e usa `WeakenedTrait.maximum` como CD/rank efetivo da manutenção.
- `executePowerMultiattackWithWeaken` e `executePowerSplitWithWeaken` já
  resolvem cada alvo de forma independente, mas rejeitam o extra antes do
  roller e não retornam a solicitação de manutenção.

## Contrato

1. O único extra habilitador é `concentracao-enfraquecer`, aplicado a
   `enfraquecer`; a falha genérica de duração `concentracao` não é convertida
   em manutenção especializada.
2. Cada alvo com hit, salvamento falho, perda efetiva maior que zero e
   `weakenedTrait.concentration === true` recebe uma
   `ConcentrationPowerWeakenRequest` em `target.concentration` e na coleção
   agregada `concentrationWeakens`.
3. Miss, resistência bem-sucedida, resultado capped, ausência do extra e
   terceiro estado sem nova perda não criam solicitação.
4. `Multiattack` usa a resolução integral já produzida. `Split` preserva o
   rank efetivo no `WeakenedTrait.maximum`; a solicitação mantém a identidade
   do poder e a manutenção lê esse snapshot do ledger, sem voltar ao rank
   integral para a CD.
5. As solicitações são independentes. O domínio não cria scheduler, não
   agrupa ações e não permite manter vários alvos com uma única ação padrão.
6. `Secondary Effect`, `Progressive Weaken`, eventos, imutabilidade e o
   contrato de ação inicial permanecem inalterados.

## Fora de escopo

- scheduler global, consumo automático por turno, persistência remota,
  replay, autorização, UI e adapter Firebase;
- Homing, Reaction, Area, Selective e outras composições sem produtor explícito;
- nova identidade temporal para Weaken, já que o ledger do traço existente é a
  fonte de verdade da manutenção unitária.

## Critérios de aceite

- RED reproduz a rejeição atual nos dois wrappers.
- GREEN publica uma solicitação por alvo enfraquecido e não publica para miss,
  resistência ou resultado sem perda.
- Split mantém `maximum` e CD da manutenção no rank reduzido.
- Regressão, typecheck, lint, Prettier, build e diff check passam.
