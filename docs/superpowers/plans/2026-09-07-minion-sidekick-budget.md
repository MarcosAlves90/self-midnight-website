# Plano: orçamento declarativo de Minion e Sidekick

## Fatia

Corrigir o catálogo de vantagens e tornar consultável o orçamento de pontos de
poder de Capanga/Minion e Sidekick, sem criar ainda a entidade vinculada.

## Passos TDD

1. Escrever RED para as duas definições, orçamento por rank, ranks inválidos e
   IDs que não são de companheiro.
2. Implementar catálogo oficial, remover o `maxRanks` não confirmado de
   Capanga e criar a função pura de orçamento.
3. Atualizar testes de catálogo e do modelo de IA para expor Sidekick e os
   multiplicadores sem quebrar packs antigos.
4. Rodar foco, regressão, typecheck, lint, build, Prettier e diff check.
5. Atualizar Obsidian com fonte, limite, métrica e publicação; commit e push em
   `origin/release/general`.

## Critério de saída

O catálogo reconhece Capanga e Sidekick, qualquer caller pode consultar seu
orçamento por graduação de forma determinística e nenhum código passa a
confundir entidade completa com Equipment ou Summon.
