# Design — Cura em Área com Estabilizar

**Data:** 2026-09-04  
**Status:** em implementação  
**Escopo:** operação automática de estabilização para múltiplos alvos

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 162: Healing usa ação padrão, alcance Close e o extra
  Area concede o mesmo benefício a todos os sujeitos na área.
- Cap. 6, p. 163: o extra Stabilize dispensa o teste para estabilizar um
  personagem Dying, mas mantém a ação padrão.

## Problema

`executePowerCureArea` representa a Cura rolada para condições de Dano e
rejeita `estabilizar`. A plataforma não tinha uma fronteira para aplicar a
estabilização automática a vários Moribundos sem inventar uma resolução d20.

## Decisão

- Adicionar `executePowerCureStabilizeArea` com lista ordenada e sem duplicatas.
- Exigir `area`, `estabilizar`, participantes existentes e pelo menos um alvo
  Moribundo antes de consumir a ação.
- Remover somente as instâncias `moribundo` encontradas, preservar as demais
  condições e registrar os eventos na ordem dos alvos.
- Adicionar `executePowerCureAreaUse` como dispatcher: a combinação automática
  segue para a operação especializada; as demais continuam em
  `executePowerCureArea`.

## Fora de escopo

- Geometria, raio, linha de efeito e seleção automática de alvos.
- Ressurreição em Área, Empático em Área e qualquer rolagem para os demais
  efeitos da Cura.
- UI, persistência, histórico e replay.
