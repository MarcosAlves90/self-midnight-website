# Plano: perfil estrutural mínimo de Construct

## Fatia

Adicionar metadata declarativa de Construct ao modelo de personagem e ao pack,
sem criar uma segunda ficha ou um executor de entidade.

## Passos TDD

1. Escrever RED para os dois pares de habilidades, flags obrigatórias e
   rejeição de perfil malformado.
2. Implementar tipos/validação de Construct e conectar o perfil à ficha,
   mapper local/remoto e intercâmbio.
3. Atualizar o modelo de IA com um exemplo de Construct e preservar packs sem o
   campo.
4. Rodar foco, regressão, typecheck, lint, build, Prettier e diff check.
5. Atualizar Obsidian com regra, evidência, métrica e publicação; commit e push
   em `origin/release/general`.

## Critério de saída

Uma ficha pode declarar de forma validável que é um Construct, exportar/importar
essa informação e continuar compatível com fichas antigas, sem inferir ações,
custos ou autoridade de campanha.
