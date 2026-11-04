# Plano: ficha reduzida de quartel-general

## Fatia

Adicionar o perfil declarativo de quartel-general ao contrato de Equipment,
com a tabela de tamanho do livro e intercâmbio compatível.

## Passos TDD

1. Escrever RED para custos de tamanho, HQ válida, Toughness inválida,
   Feature duplicada, tamanho desconhecido e Device incompatível.
2. Escrever RED para preservação no export/import e rejeição no pack portátil.
3. Implementar tipos, tabela e validação no domínio de assets.
4. Reutilizar a validação na fronteira de `midnight.character-pack` e ampliar
   o modelo/guidance de IA com um exemplo de HQ.
5. Rodar foco, regressão, typecheck, lint, build, Prettier e diff check.
6. Atualizar Obsidian com regra, evidência, métrica e backlog; commit e push em
   `origin/release/general`.

## Critério de saída

Um Equipment pode declarar uma ficha reduzida de quartel-general estruturada,
com tamanho, resistência e Features coerentes com o PDF, ser exportado e
reimportado por humano/agente, sem conectar permissões, cena ou persistência
remota.
