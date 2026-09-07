# Plano: perfis operacionais de arma e armadura

## Fatia

Entregar o contrato validado e intercambiável de perfil de combate para
assets `equipment`, sem executar regras de combate.

## Passos TDD

1. Escrever RED no domínio de assets para aceitar perfis válidos, rejeitar
   Device com perfil, validar weapon/armor e manter assets legados.
2. Escrever RED no importador para rejeitar perfil malformado e preservar o
   perfil válido em export/import.
3. Implementar tipos e validação no domínio de assets.
4. Implementar a validação equivalente na fronteira `midnight.character-pack`
   e ampliar o guia de IA com schema e exemplos.
5. Rodar testes focados, regressão, typecheck, lint, build, Prettier e diff
   check.
6. Atualizar Obsidian, métrica, índice, mapa de cobertura, gap de
   equipamento e tarefas; publicar a fatia em `origin/release/general`.

## Critério de saída

Um equipamento comum pode carregar perfil de arma ou armadura, o pack pode
ser editado por humano/agente e reimportado, inputs inválidos falham com
paths determinísticos e nenhum resolver ou estado de sessão é alterado.
