# Especificação: Indefeso como condição de segundo grau em Aflição

## Objetivo

Disponibilizar `Indefeso` como escolha válida para o segundo grau de uma Aflição, fazendo com que a configuração usada pelo editor de poderes também seja aceita pelo executor de salvamento e aplicada à sessão.

## Evidência normativa

O livro em inglês de Mutants & Masterminds Deluxe Hero's Handbook lista `Defenseless` entre as condições de falha de segundo grau de Affliction (Cap. 6, p. 149). A implementação deve usar o identificador canônico já adotado pelo motor: `indefeso`.

## Contratos e invariantes

- O catálogo de segundo grau contém uma única opção `indefeso` com rótulo `Indefeso`.
- `executePowerSavingThrowWithAffliction` aceita essa opção sem alterar a resolução do salvamento, a progressão de graus ou as regras de condições extras.
- A condição aplicada preserva participante, estágio, origem e duração definidos pelo executor existente.
- Catálogos de primeiro e terceiro grau permanecem inalterados.
- Configurações antigas continuam válidas e produzem os mesmos resultados.

## Fora de escopo

- Criar novos produtores de `Indefeso` fora do efeito Aflição.
- Alterar a projeção de defesas ativas, já coberta por uma fatia anterior.
- Modelar novas regras de recuperação, duração ou interação da condição.

## Critérios de aceite

1. Um poder de Aflição configurado com `aflicaoGrau2: "indefeso"` gera uma condição `indefeso` no estágio 2 após falha correspondente.
2. O teste regressivo da configuração padrão continua passando.
3. Typecheck, lint, build e suíte completa passam.
