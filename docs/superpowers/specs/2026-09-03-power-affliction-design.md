# Design — Aflição derivada das opções do poder

## Objetivo

Transformar a configuração persistida do efeito `aflicao` em um salvamento com os três estágios de condição aplicáveis, mantendo a resolução do teste e a mutação da sessão em seus módulos existentes.

## Contrato

- `executePowerSavingThrowWithAffliction` recebe um poder com efeito `aflicao`, o alvo e um `conditionInstanceIdPrefix` único para a operação.
- O salvamento usa `aflicaoResistencia`, com `fortitude` como padrão compatível com a UI; somente `fortitude` e `vontade` são aceitos.
- `aflicaoGrau1`, `aflicaoGrau2` e `aflicaoGrau3` selecionam as condições dos estágios; quando ausentes, cada estágio usa a primeira opção de seu catálogo.
- A condição selecionada é aplicada pelo `applyAfflictionStage`, escolhendo o maior estágio não superior ao grau de falha.

## Invariantes

- A configuração do `Power` é a fonte da verdade; o request não precisa duplicar o tipo de salvamento.
- Opções desconhecidas ou fora do catálogo são rejeitadas antes de rolar.
- O prefixo fornecido identifica cada instância e evita ids determinísticos colidirem em aplicações sucessivas.
- Resistência não aplica condição, mas o uso do poder continua consumindo a ação pelo executor de salvamento.
- Poder, request, sessão e condições de entrada permanecem imutáveis.

## Fora de escopo

- Consequências de dano/fadiga combinadas com Aflição.
- Progressiva, cumulativa, condição extra, grau limitado e recuperação instantânea.
- Persistência do prefixo, histórico, autorização e UI de aplicação.
