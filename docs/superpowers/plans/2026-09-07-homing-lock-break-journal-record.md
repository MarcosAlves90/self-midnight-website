# Plano: record de journal para lock break Homing

## Objetivo

Compor o command autorizado de quebra de lock com o envelope já suportado pelo
journal, sem mudar o reducer nem criar infraestrutura remota.

## Tarefas

1. Adicionar testes RED para a factory genérica de record e para o record
   autorizado de Homing: metadados, cópia defensiva, append/replay e rejeição
   de metadata/autorização inválidas.
2. Implementar `EncounterEventRecordMetadata` e
   `createEncounterEventRecord` no journal, preservando validação e clone.
3. Implementar `createAuthorizedHomingLockBreakEventRecord` usando o command
   autorizado e a factory do journal; exportar tipos/funções pelo barrel.
4. Rodar foco, regressão, typecheck, lint, build, Prettier e diff check.
5. Atualizar o Obsidian com fonte do PDF, evidência, limites, commit e métrica.

## Critério de aceite

Um caller autorizado cria um `EncounterEventRecord` completo e serializável,
o journal aceita/reproduz o evento, um caller não autorizado falha antes da
criação, e todo o comportamento anterior permanece compatível.
