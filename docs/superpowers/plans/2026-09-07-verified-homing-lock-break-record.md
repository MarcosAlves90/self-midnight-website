# Plano: caller verificado para record de lock break Homing

## Objetivo

Eliminar a composição manual entre token Firebase já verificado, autorização
Homing e record de journal, preservando o boundary de confiança.

## Tarefas

1. Adicionar testes RED para token com role, token sem role e metadata/record
   produzido pela composição.
2. Implementar a factory pura no adapter Firebase usando as funções públicas
   existentes; não importar Firebase para o domínio.
3. Rodar foco, regressão, typecheck, lint, Prettier, build e diff check.
4. Atualizar as notas Obsidian, a métrica e o backlog com fonte, commit e
   limites.

## Critério de aceite

Um token `DecodedIdToken` já verificado com a role de observador gera um
record autorizado completo; token sem a role falha antes da criação; nenhum
path de verificação remota é chamado pelo adapter.
