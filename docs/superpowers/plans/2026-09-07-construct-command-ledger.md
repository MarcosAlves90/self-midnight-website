# Plano: comando de Construct integrado ao turno

## Objetivo

Representar a regra de comando do Cap. 7 como uma operação pura e testável que
atravessa o registro de sessão e o orçamento do encontro: owner explícito,
última ordem e consumo de uma ação de movimento.

## Fatias de implementação

1. Escrever RED em
   `src/modules/encounter-session-state/domain/construct-command.test.ts`:
   registrar controle, emitir ordens, preservar última ordem, exigir registro
   compatível e rejeitar actor não owner/texto vazio/owner sem movimento.
2. Implementar a operação no boundary `encounter-session-state`, usando a
   semântica derivada do perfil e `applyEncounterEvent` para o gasto real.
3. Exportar o contrato pelo barrel e manter cópia defensiva.
4. Rodar foco, typecheck, lint, suíte, build, Prettier e diff check.
5. Atualizar o Obsidian, commitar e publicar em `release/general`.

## Critério de aceite

O motor consegue registrar um owner explícito e a última ordem textual de um
Construct, diferencia interpretação literal/interpretativa, exige o registro
compatível na sessão e consome a ação de movimento real do owner ativo, sem
executar efeitos ou aceitar caller não autorizado.
