# Plano: Cura de doença e veneno com Área

**Spec:** `docs/superpowers/specs/2026-09-03-cure-disease-poison-area-design.md`

## Tarefas

- [x] Escrever testes vermelhos para contrato, múltiplos alvos, validação,
      imutabilidade e guarda de ação por turno.
- [x] Implementar o contrato público, a criação DRY dos modificadores e a
      operação em área, exportando tipos e função pelo módulo de poderes.
- [ ] Rodar testes focados, typecheck, lint, Prettier, build e suíte completa.
- [ ] Atualizar o ledger SDD e as notas Obsidian com evidências e commits.
- [ ] Fazer commit e push em `origin/release/general`, mantendo `origin/main`
      inalterada.

## Critérios de aceite

- A Cura com Área concede o bônus do rank a todos os alvos selecionados.
- Cada alvo possui proteção consumível independente.
- A execução consome uma única ação e respeita uma Cura por turno.
- Entradas inválidas não deixam efeitos parciais.
- O comportamento unitário existente permanece coberto e inalterado.
