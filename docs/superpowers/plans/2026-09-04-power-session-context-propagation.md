# Plano: propagação de contexto nos wrappers de poder

## Fatia

- [x] Confirmar a regra de Dazed no PDF primário.
- [ ] Adicionar regressões para dispatcher, wrapper de ataque e wrapper de
      salvamento com sessão.
- [ ] Executar RED antes da implementação.
- [ ] Encaminhar SessionState por todos os wrappers de poder que já o recebem.
- [ ] Manter APIs sem sessão compatíveis.
- [ ] Executar GREEN, suíte e validações estáticas.
- [ ] Atualizar o ledger do SDD e o Obsidian.
- [ ] Commitar e publicar na origin/release/general.

## Critério de aceite

Uma chamada de poder com participante Tonto não pode gastar move ou full em
nenhum wrapper coberto, enquanto chamadas existentes sem sessão mantêm o
resultado anterior.
