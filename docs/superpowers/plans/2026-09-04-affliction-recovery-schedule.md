# Plano: agendamento de recuperação de Aflição

## Fatia

- [x] Confirmar no PDF primário o momento “ao fim do turno” (Cap. 6, p. 149).
- [x] Adicionar testes de agendamento, momento, validação e ausência de ação.
- [x] Executar RED antes da implementação.
- [x] Integrar `afflictionRecoverySaves` à transição sem misturar a agenda
  Progressiva.
- [x] Executar GREEN, suíte e validações estáticas.
- [x] Atualizar o ledger do SDD e o Obsidian.
- [x] Commitar e publicar na `origin/release/general` (`bd3f93d`).

## Risco controlado

O agendamento é explícito e validado antes de qualquer mutação. A chave do
mapa define o turno encerrado, evitando executar recuperação no início do
turno errado.
