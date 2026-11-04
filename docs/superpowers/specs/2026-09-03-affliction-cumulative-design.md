# Design: Aflição Cumulativa

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Contexto

O aplicador de Aflição já substitui um estágio menor por um maior e ignora uma
nova aplicação igual ou inferior. Esse é o comportamento padrão do livro, mas
o catálogo também oferece o extra `cumulativo`, que soma os graus de falha
atuais aos graus já presentes no alvo.

## Decisão

Adicionar uma opção explícita ao aplicador de Aflição e ativá-la somente
quando o poder possuir o extra `cumulativo` aplicado ao efeito `aflicao`.

- A aplicação normal permanece inalterada.
- Na modalidade cumulativa, a soma usa o estágio persistido da mesma Aflição e
  o grau da falha atual.
- O resultado é limitado ao maior estágio declarado pelo poder; alcançar ou
  ultrapassar esse estágio não cria uma condição duplicada.
- Ao avançar, as condições relacionadas anteriores são removidas e apenas a
  condição final é aplicada, preservando a progressão não cumulativa do estado.
- A origem do efeito continua sendo a identidade do poder/efeito, e os eventos
  seguem ordenados como remoção seguida de aplicação.

## Invariantes

1. Resistência ou ausência de estágio não altera a sessão.
2. A entrada e a tabela de estágios permanecem imutáveis.
3. Aflições com fontes diferentes não contribuem para a soma.
4. Uma condição já no estágio máximo não é duplicada.
5. O extra é resolvido por ID e escopo de efeito, nunca pelo nome ou descrição.

## Não objetivos

- Implementar `Progressiva`, salvamentos de manutenção ou temporização.
- Implementar `Condição Extra`, `Grau Limitado` ou a semântica de Enfraquecer.
- Derivar estágio ou condições do texto livre do poder.
