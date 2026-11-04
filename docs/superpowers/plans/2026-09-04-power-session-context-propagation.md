# Plano: propagação de contexto nos wrappers de poder

## Fatia

- [x] Confirmar a regra de Dazed no PDF primário.
- [x] Adicionar regressões para dispatcher, wrapper de ataque e wrapper de
  salvamento com sessão.
- [x] Executar RED antes da implementação.
- [x] Encaminhar SessionState por todos os wrappers de poder que já o recebem.
- [x] Manter APIs sem sessão compatíveis.
- [x] Executar GREEN, suíte e validações estáticas.
- [x] Atualizar o ledger do SDD e o Obsidian.
- [x] Commitar e publicar na origin/release/general.

## Critério de aceite

Uma chamada de poder com participante Tonto não pode gastar move ou full em
nenhum wrapper coberto, enquanto chamadas existentes sem sessão mantêm o
resultado anterior.
