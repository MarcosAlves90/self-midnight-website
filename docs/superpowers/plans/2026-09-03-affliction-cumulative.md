# Plano: Aflição Cumulativa

**Spec:** `docs/superpowers/specs/2026-09-03-affliction-cumulative-design.md`

## Tarefas

- [x] Escrever testes vermelhos para soma de graus, estágio máximo,
      imutabilidade e escopo do modificador.
- [x] Implementar a opção cumulativa no aplicador e ativá-la no executor de
      Aflição apenas para o extra `cumulativo` do efeito correto.
- [x] Rodar testes focados, typecheck, lint, Prettier, build e suíte completa.
- [x] Atualizar ledger SDD e notas Obsidian com evidências e commits.
- [x] Fazer commit e push em `origin/release/general`, mantendo `origin/main`
      inalterada.

## Critérios de aceite

- Duas falhas de um grau produzem o segundo estágio de uma Aflição Cumulativa.
- A soma não atravessa o maior estágio configurado.
- Aflição sem o extra conserva o comportamento atual.
- Fontes diferentes não são somadas.
- Nenhuma validação ou resistência produz condição parcial.
