# Especificação — Bônus de Cura em Resistência contra Doença/Veneno

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** integração do bônus de Cura no salvamento de Resistência de Dano

## Contexto

O motor já permite que Cura grave no alvo um bônus unitário para o próximo
salvamento contra descritores `doença` ou `veneno`. A operação composta de Dano,
porém, resolve a Resistência diretamente e só coleta penalidades da própria
fonte `damage-resistance`. Um poder de Dano com esses descritores, portanto,
não atravessa o contrato de consumo do bônus.

## Regra e decisão

O salvamento de Resistência contra Dano é um salvamento aplicável quando o
poder possui o descritor correspondente. A operação deve coletar todos os
modificadores temporários compatíveis com `salvamento` e os descritores do
poder, consumindo os que declararem `next-applicable-check` antes da rolagem.

O estado retornado deve refletir a remoção do modificador e a aplicação das
consequências posteriores. A resposta expõe os eventos de consumo junto dos
eventos da consequência e da verificação imediata de Moribundo, quando houver,
para que a camada superior possa persistir a transição completa.

## Invariantes

- Um bônus compatível altera a Resistência exatamente uma vez.
- O bônus é consumido após entrar no salvamento, inclusive quando a Resistência
  falha.
- Um descritor incompatível preserva o bônus para uso futuro.
- Penalidades persistentes de `damage-resistance` continuam aplicadas.
- Em um erro de ataque, não há salvamento nem consumo de bônus.
- A sessão e o request de entrada permanecem imutáveis.
- A API sem sessão e os caminhos de ataque já existentes permanecem compatíveis.

## Fora de escopo

- Aplicação/progressão de doença ou veneno.
- Inferência de descritores, imunidade, Tratamento ou autorização de cena.
- Alterações na fórmula de Dano, Resistência, Moribundo ou nas consequências.
- UI, persistência remota e histórico além dos eventos já retornados pela operação.
