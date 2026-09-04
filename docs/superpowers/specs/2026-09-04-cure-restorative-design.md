# Design — Cura Restauradora contra Enfraquecer

**Data:** 2026-09-04  
**Status:** em implementação  
**Escopo:** restauração explícita de pontos temporariamente perdidos por Weaken

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 163: o extra Restorative permite restaurar pontos
  removidos por Weaken com descritores apropriados, em quantidade igual ao rank
  da Cura.
- Na mesma página, Incurable impede o contra-ataque por Restorative sem o
  extra Persistent; o alvo deve recuperar normalmente.

## Problema

O motor registra `WeakenedTrait` e recupera um ponto por turno, mas não possui
uma operação de Healing para restaurar esses pontos. Também não conserva no
ledger se o Weaken foi marcado como Incurable.

## Decisão

- Adicionar `incurable?: boolean` ao ledger, preservando estados legados sem o
  campo; o executor de Weaken grava a marca quando o efeito possui Incurable.
- Adicionar o evento explícito `remove-weakened-trait` para a restauração total.
- Adicionar `executePowerCureRestorative`, que exige Restorative, aceita o
  `traitId` afetado, restaura até o rank da Cura e consome a ação declarada sem
  rolagem adicional, pois a regra fornece diretamente a quantidade restaurada.
- Bloquear a operação para ledger Incurable quando a Cura não possui
  Persistent; com Persistent, a restauração é permitida.

## Fora de escopo

- Inferir descritores compatíveis, múltiplos traços por chamada, objetos,
  Área, alcance, UI, persistência e histórico.
