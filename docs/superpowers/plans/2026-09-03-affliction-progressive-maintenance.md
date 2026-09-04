# Plano: salvamento de manutenção de Aflição Progressiva

**Spec:** `docs/superpowers/specs/2026-09-03-affliction-progressive-maintenance-design.md`

## Tarefas

- [x] Escrever testes vermelhos para sucesso, progressão de um grau, teto,
      terceiro grau, bônus temporário e ausência de consumo de ação.
- [x] Implementar o executor puro de manutenção e a opção de estágio explícito
      no aplicador compartilhado.
- [x] Exportar o contrato, rodar testes focados, typecheck, lint, Prettier,
      build e suíte completa.
- [ ] Atualizar ledger SDD e notas Obsidian com evidências e commits.
- [ ] Fazer commit e push em `origin/release/general`, mantendo `origin/main`
      inalterada.

## Critérios de aceite

- Salvamento bem-sucedido remove a Aflição ativa de primeiro/segundo grau.
- Salvamento falho eleva de 1 para 2, sem saltar diretamente para 3.
- Estágio máximo não cria cópia nem ultrapassa o catálogo.
- Terceiro grau não rola e retorna erro de recuperação externa.
- O orçamento de ações do encontro não é tocado.
