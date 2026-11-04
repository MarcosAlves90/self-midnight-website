# Design — Persistente em Cura contra Dano Incurável

**Data:** 2026-09-04  
**Status:** concluído  
**Escopo:** impedir Cura comum de remover consequências de Dano marcadas como Incuráveis

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 163: Persistent permite que Healing remova efeitos
  Incurable e custa +1 ponto flat.

## Problema

O executor de Dano cria condições e penalidades de Resistência, mas esses
registros não têm a origem mecânica Incurable. `executePowerCure` remove as
consequências normalmente, mesmo quando o poder de Dano possui Incurable.

## Decisão

- Adicionar `incurable?: boolean` opcional a `ConditionInstance` e
  `TemporaryModifier`, mantendo estados históricos válidos.
- `executePowerAttackWithDamageResistance` deriva a marca do extra Incurable
  aplicado ao efeito Dano e passa contexto explícito ao aplicador de
  consequências.
- Cura comum, Área, À Distância e Percepção só consideram consequências
  Incuráveis recuperáveis quando o poder de Cura possui Persistent.
- Ressurreição também exige Persistent para restaurar um Morto Incurável.
- Estados sem a marca continuam sendo recuperáveis; nenhuma inferência é feita
  a partir de texto livre ou da origem.

## Validação

- 57 testes focados passaram em Cura comum, Área, Ressurreição, produtor de
  Dano e aplicador de consequências.
- Suíte completa: 144 arquivos e 1030 testes aprovados.
- `npm run type`, `npm run lint`, `npm run build` e `git diff --check` passaram;
  o lint mantém quatro avisos preexistentes fora desta fatia.

## Fora de escopo

- Combinação com efeitos Incurable que não sejam consequências de Dano,
  múltiplas fontes simultâneas, Affects Objects, descritores, UI, persistência
  e histórico.
