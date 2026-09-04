# Plano: Projeção de Enfraquecer em perícias

**Spec:** `docs/superpowers/specs/2026-09-03-weakened-trait-projection-design.md`

## Tarefas

- [x] Escrever testes vermelhos para somatório, isolamento, habilidade-base,
      perícia direta e compatibilidade sem sessão.
- [x] Expor o total enfraquecido no estado de sessão sem mutação.
- [x] Integrar a projeção em perícias normais, fixas, Maestria, equipe,
      oposição e comparação.
- [x] Rodar gates completos, atualizar SDD e sincronizar o Obsidian.

## Critérios de aceite

- Uma perda em `INT` reduz o modificador de `Investigação` que usa `INT`.
- Uma perda em `Investigacao` reduz somente essa perícia.
- Perdas de várias fontes somam para o mesmo participante e traço.
- Outro participante e outro traço não sofrem alteração.
- Chamadas legadas sem sessão continuam produzindo os mesmos modifiers e
  ranks.
