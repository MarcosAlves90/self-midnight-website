# Design — Compatibilidade de descritores em Cura Restaurativa

**Data:** 2026-09-04  
**Status:** concluído  
**Escopo:** impedir que Restorative restaure uma perda de Weaken com descritor incompatível

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 163: Restorative restaura pontos removidos por Weaken
  com os descritores apropriados, citando injury, disease e poison como exemplos.

## Problema

`WeakenedTrait` só conserva o traço, a quantidade e a origem textual. Portanto,
o executor Restorative não consegue distinguir uma perda de origem `doença` de
uma Cura de descritor `mágico`.

## Decisão

- Adicionar `descriptors?: readonly string[]` ao ledger; o produtor de
  Enfraquecer copia os descritores do poder no momento da aplicação.
- Considerar compatível quando os conjuntos normalizados (caixa, acentos e
  espaços periféricos) compartilham ao menos um descritor.
- Preservar estados legados sem metadado de descritor: sem evidência histórica
  suficiente para rejeitar, o executor mantém a compatibilidade permissiva.
- Preservar também a semântica de poderes sem descritor: ambos os conjuntos
  vazios são compatíveis; um conjunto vazio não combina com um conjunto não
  vazio.
- Rejeitar incompatibilidade antes de consumir a ação e antes de mutar a sessão.

## Fora de escopo

- Inferir hierarquia semântica entre descritores, como `doença` e `biológico`.
- Expansão de descritores amplos, múltiplos alvos/traços, Área, objetos, UI,
  persistência e histórico.
