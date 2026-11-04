# Plano: ficha reduzida de veículo

## Fatia

Adicionar o perfil declarativo de veículo ao contrato de Equipment, com bases
de tamanho e intercâmbio compatível.

## Passos TDD

1. Escrever RED para tabela de bases, veículo válido, modo duplicado, movimento
   ausente, valores abaixo da base e Device incompatível.
2. Escrever RED para preservação no export/import e rejeição no pack portátil.
3. Implementar tipos, tabela e validação no domínio de assets.
4. Reutilizar a validação na fronteira de `midnight.character-pack` e ampliar
   o guia de IA com um exemplo de veículo.
5. Rodar foco, regressão, typecheck, lint, build, Prettier e diff check.
6. Atualizar Obsidian com regra, evidência, métrica e backlog; commit e push em
   `origin/release/general`.

## Critério de saída

Um Equipment pode declarar uma ficha reduzida de veículo estruturada, com
valores coerentes com o tamanho e modos de movimento explícitos, ser exportado
e reimportado por humano/agente, sem conectar execução de cena ou persistência
remota.
