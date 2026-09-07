# Plano — Aplicação do resultado de Technology no lifecycle de Equipment

## Tarefa 1 — RED da decisão

- Escrever testes para sucesso normal, sucesso jury-rigged por modo, falha,
  falha automática, modo ausente e resultado incompatível.
- Atualizar a preparação para transportar o modo de dano explícito do
  jury-rigged.

## Tarefa 2 — GREEN do factory

- Implementar `createEquipmentRepairLifecycleDecision`.
- Reutilizar tipos de skill-resolution e lifecycle sem aplicar estado.
- Garantir que requests incompatíveis e falhas não emitam eventos.

## Tarefa 3 — Gate e documentação

- Rodar foco, regressão, typecheck, lint, Prettier, diff check e build.
- Atualizar Obsidian com a ponte, a incerteza de seleção de dano e o commit.
- Publicar em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar quando o caller puder transformar um resultado de Technology em evento
normal/jury-rig serializável sem mutar o ledger e sem esconder falha ou
autorização.
