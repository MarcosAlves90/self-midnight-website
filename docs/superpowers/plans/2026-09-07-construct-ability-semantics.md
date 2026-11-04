# Plano: semântica das habilidades ausentes de Construct

## Objetivo

Traduzir o perfil estrutural persistido de Construct para a metadata canônica
de habilidades ausentes e para um resumo declarativo dos dois modos do livro,
sem acoplar o módulo a mutações de sessão ou a executores de combate.

## Fatias de implementação

1. Escrever RED em `src/modules/constructs/domain/construct-ability-semantics.test.ts`:
   cobrir automaton, intelecto imóvel, arrays isolados e perfil inválido.
2. Implementar tipos e `getConstructAbilitySemantics`, usando os IDs de
   habilidade existentes no `session-state`.
3. Exportar o helper pelo barrel de `constructs` e validar a integração
   documental com a API de `absentAbilities` já existente.
4. Rodar foco, typecheck, lint, suíte completa, build, Prettier e diff check.
5. Atualizar Obsidian com regra, fronteira, evidência, testes e novo backlog;
   commitar e publicar na `release/general`.

## Critério de aceite

Um caller consegue obter, de forma determinística e sem mutação, os IDs que
devem ser passados ao registro de sessão e o modo estrutural que a futura
resolução poderá consumir. Perfis legados/invalidos não produzem inferência.
