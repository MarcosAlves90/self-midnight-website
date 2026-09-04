# Plano: guarda de ação para Tonto

## Fatia

- [x] Confirmar no PDF primário a limitação de `Dazed` (Cap. 1, p. 17).
- [x] Adicionar testes para guarda, ações permitidas, compatibilidade e
  ausência de mutação.
- [x] Executar RED antes da implementação.
- [x] Criar leitura centralizada da restrição no estado de sessão.
- [x] Encaminhar sessão aos executores básicos de ataque/salvamento.
- [x] Executar GREEN, suíte e validações estáticas.
- [x] Atualizar o ledger do SDD e o Obsidian.
- [ ] Commitar e publicar na `origin/release/general`.

## Risco controlado

O contexto é opcional para manter consumidores antigos. A guarda fica no ponto
único que emite o evento `spend-action`, antes da aplicação do evento.
