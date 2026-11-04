# Especificação: validação de gatilho obrigatório em Reaction

## Contexto

O runtime já exigia `reactionTrigger` ao executar uma Reaction, mas a
validação da ficha não apontava o problema. Uma ficha com efeito Reaction
intrínseco ou com o extra Reaction podia permanecer sem circunstância e só
falhar quando o jogador tentasse usá-la.

Fonte primária: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). A regra exige uma circunstância específica para ativar a Reaction.

## Decisão

- Considerar obrigatório um `reactionTrigger` para toda ação efetiva `reacao`.
- Detectar a ação efetiva após a conversão do extra Reaction.
- Emitir um erro de construção no caminho
  `powers[i].effectOptions.<effectId>.reactionTrigger` quando o gatilho faltar.
- Manter o diagnóstico de ação não conversível separado; não substituir nem
  remover dados legados automaticamente.
- Preservar o runtime como última barreira de segurança.

## Critérios de aceite

- Reaction intrínseca sem gatilho gera erro.
- Efeito padrão/livre com extra Reaction sem gatilho gera erro.
- Gatilho configurado não gera esse erro.
- Ações não-Reaction não exigem gatilho.
- O diagnóstico não altera a ficha e pode coexistir com os demais relatórios.

## Fora de escopo

Escolha ou validação semântica do texto do gatilho, catálogo fechado,
descoberta/dispatch automático, prioridade, interrupção, janela, expiração,
autorização, persistência, replay e composições com outros extras.
