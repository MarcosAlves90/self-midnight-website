# Plano: conversão de ação com contexto de sessão

## Fatia

- [x] Confirmar no PDF primário a conversão de Dazed e o bloqueio de Stunned.
- [ ] Adicionar testes para conversão permitida, bloqueio e ausência de
      mutação.
- [ ] Executar RED antes da implementação.
- [ ] Criar fachada contextual em encounter-session-state.
- [ ] Preservar o agregado encounter-state puro e a API legada.
- [ ] Executar GREEN, suíte e validações estáticas.
- [ ] Atualizar o ledger do SDD e o Obsidian.
- [ ] Commitar e publicar na origin/release/general.

## Critério de aceite

Com sessão, Tonto consegue converter standard em move; Atordoado não consegue;
chamadas legadas ao agregado continuam sem alteração.
