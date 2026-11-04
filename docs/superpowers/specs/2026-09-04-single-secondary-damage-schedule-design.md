# Single-target Secondary Effect — Damage Schedule — Design Spec

## Objetivo

Expor o schedule do `Secondary Effect` nos ataques unitários de `Damage`, alinhando o resultado ao contrato já usado por Affliction e Weaken.

## Fonte primária e regra

- **Mutants & Masterminds Deluxe Hero's Handbook**, PDF em inglês fornecido pelo usuário.
- Cap. 6, p. 196 impressa (folha física 197): um efeito instantâneo com `Secondary Effect` repete na rodada seguinte, no fim do turno do atacante, com resistência normal e sem novo ataque; a mesma origem não acumula.

## Evidência do gap

`executePowerAttackWithDamageResistance` já criava `secondaryEffect`, mas não retornava a projeção do ledger. O caminho Homing herdava a request no hit, porém callers precisavam reconstruir manualmente a agenda.

## Decisão

- Adicionar `secondaryEffectSchedule` opcional ao resultado unitário de Dano.
- Criá-lo apenas quando houver hit e `efeito-secundario`, usando o request já existente e o ledger comum.
- Preservar miss, resistência, consequências, Homing e todos os campos anteriores.

## Critérios de aceite

- Hit expõe schedule com `dueTurnKey` no próximo turno.
- Miss não expõe schedule.
- Homing que acerta expõe o schedule da retentativa.
- Suíte, typecheck, lint, Prettier, build e diff check passam.
