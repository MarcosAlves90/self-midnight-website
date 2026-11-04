# Plano — Secondary Effect não acumulável por ocorrência

## Objetivo

Corrigir a fila de Secondary Effect para representar o adiamento da nova
ocorrência sem remover o vencimento da ocorrência anterior.

## Restrições

- Preservar id e o formato de agendas antigas.
- Manter o estado imutável e a deduplicação determinística.
- Limitar a mudança ao domínio da fila e aos contratos diretamente afetados.
- Usar TDD: teste falhando, implementação mínima, regressão e gate completo.

## Tarefas

- [ ] Escrever testes RED para ocorrências em rodadas consecutivas,
      idempotência e compatibilidade sem occurrenceId.
- [ ] Adicionar occurrenceId opcional e derivado na criação/validação.
- [ ] Deduplicar por ocorrência, permitindo o mesmo id lógico em rodadas
      diferentes.
- [ ] Ajustar testes do reducer de encontro para preservar a ocorrência
      anterior.
- [ ] Executar focused tests, suíte completa, typecheck, lint, Prettier,
      build e git diff --check.
- [ ] Atualizar Obsidian, índice, mapa, backlog e tarefas.
- [ ] Commitar e publicar em origin/release/general.

## Fora do escopo

Persistência remota, replay completo, UI, autorização, geometria, Reaction,
Homing e novos compositores.
