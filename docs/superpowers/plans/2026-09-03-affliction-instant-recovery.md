# Plano: Recuperação Instantânea em Aflição

**Spec:** `docs/superpowers/specs/2026-09-03-affliction-instant-recovery-design.md`

## Tarefas

- [x] Escrever testes vermelhos para duração instantânea, condição extra,
      escopo do modificador e duração não instantânea.
- [x] Derivar a duração de sessão no executor de Aflição sem duplicar a regra
      entre condição principal e condições extras.
- [x] Rodar gates completos, atualizar o ledger SDD e as notas Obsidian.

## Critérios de aceite

- Uma Aflição com duração `instantaneo` e `recuperacao-instantanea` cria
  condições com duração de uma rodada.
- O avanço de rodada remove automaticamente essas condições.
- Condições extras recebem a mesma duração.
- Um modificador com escopo incompatível não ativa a duração.
- Durações `sustentado` e equivalentes não são reduzidas artificialmente a uma
  rodada.
