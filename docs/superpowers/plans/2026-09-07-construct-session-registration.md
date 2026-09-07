# Plano: registro de Construct na sessão

## Objetivo

Criar uma fronteira explícita entre ficha Construct e o evento canônico de
registro de participante, sem deslocar mutação, replay ou autoridade para o
módulo de ficha.

## Fatias de implementação

1. Escrever RED em `src/modules/constructs/domain/construct-session-registration.test.ts`:
   testar automaton, intelecto imóvel, snapshot preservado e perfil inválido.
2. Implementar a factory de evento reutilizando `getConstructAbilitySemantics`.
3. Exportar a factory pelo barrel público e verificar o evento com
   `applySessionEvent`.
4. Rodar foco, typecheck, lint, suíte, build, Prettier e diff check.
5. Atualizar o Obsidian, commitar e publicar em `release/general`.

## Critério de aceite

Um caller precisa apenas do `participantId` e do perfil para obter um evento de
registro com as ausências canônicas; a aplicação do evento continua explícita
e o comportamento de fichas/participantes legados não muda.
