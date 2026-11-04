# Plano — Plano de check para reparo de Equipment

## Tarefa 1 — RED do contrato puro

- Criar testes para reparo normal, jury-rigged, ferramentas ausentes e
  aceleração de time rank.
- Integrar o plano com `resolveSkillCheck` sem duplicar a resolução.
- Cobrir labels, tipos numéricos, modo inválido e aceleração incompatível.

## Tarefa 2 — GREEN da composição

- Implementar `createEquipmentRepairCheckPlan` em módulo próprio.
- Emitir `CheckTarget`, modifiers determinísticos e duração explícita.
- Rejeitar entradas que inventariam uma combinação de regras, sem tocar no
  ledger de lifecycle.

## Tarefa 3 — Gate e documentação

- Rodar foco, regressão, typecheck, lint, Prettier, diff check e build.
- Atualizar Obsidian com Cap. 4, pp. 127–128, Cap. 7, p. 213, commit e limites.
- Publicar em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar quando o caller puder construir um check de Technology fiel às regras,
com duração e modificadores explícitos, sem o módulo executar o check ou alterar
o estado de Equipment.
