# Especificação: recuperação normal de Aflição

## Objetivo

Adicionar uma operação de manutenção para Aflições não progressivas. Ao
resistir, ela remove as condições de primeiro e segundo grau pertencentes à
mesma instância do efeito; ao falhar, mantém a condição sem avançar o grau.

## Evidência normativa

O livro em inglês de Mutants & Masterminds Deluxe Hero's Handbook determina que
o alvo de uma Aflição faz um salvamento ao fim de cada turno para remover
condições de primeiro e segundo grau. Condições de terceiro grau exigem um
minuto de recuperação ou auxílio externo (Cap. 6, p. 149).

## Contratos e invariantes

- A operação recebe a ficha do poder, ator, alvo, efeito, modificadores e CD
  opcional, seguindo a forma dos salvamentos de manutenção existentes.
- A origem `power:<powerId>:effect:<effectId>` identifica apenas as condições
  da Aflição solicitada.
- Sucesso remove todas as condições relacionadas de graus 1 e 2 e emite um
  evento por remoção.
- Falha mantém a sessão e não promove o estágio; o roller é chamado uma vez.
- Uma Aflição em terceiro grau não é removida por este salvamento e exige
  recuperação/auxílio externo.
- A operação não aceita `Progressiva`; essa regra continua exclusiva da
  operação de progressão existente.

## Fora de escopo

- Agendar automaticamente o salvamento na transição de turno.
- Modelar minuto de recuperação, Tratamento ou Cura como auxílio externo.
- Alterar a manutenção de Aflição Progressiva.

## Critérios de aceite

1. Sucesso remove uma condição normal de primeiro ou segundo grau da fonte.
2. Falha mantém a condição e não muda o estágio.
3. Terceiro grau é rejeitado sem rolar.
4. Aflição Progressiva é rejeitada por esta operação.
5. Configuração de CD, descritores e modificadores temporários segue o padrão
   atual de salvamentos de sessão.
