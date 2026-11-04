# Plano: salvamento de recuperação de Aflição

## Fatia

- [x] Confirmar no PDF primário a recuperação de primeiro/segundo grau e a
      exigência de auxílio para terceiro grau (Cap. 6, p. 149).
- [x] Adicionar testes de aceitação para sucesso, falha, terceiro grau e
  rejeição de Progressiva.
- [x] Executar RED antes da implementação.
- [x] Implementar a operação explícita reutilizando resolução e eventos
  existentes.
- [x] Executar GREEN, suíte e validações estáticas.
- [x] Atualizar o ledger do SDD e o Obsidian.
- [x] Commitar e publicar na `origin/release/general` (`82dfda9`).

## Risco controlado

A operação fica separada da progressão Progressiva e não altera o fluxo de
turnos. A remoção usa somente a origem do poder/efeito recebido, evitando
remover condições de outra Aflição ou condição manual.
