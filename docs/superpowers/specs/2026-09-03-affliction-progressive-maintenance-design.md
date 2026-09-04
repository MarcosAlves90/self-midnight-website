# Design: salvamento de manutenção de Aflição Progressiva

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte e contexto

O livro define que o alvo de uma Aflição faz um salvamento ao final de cada
turno para remover condições de primeiro e segundo grau. Em uma Aflição
Progressiva, uma falha nesse salvamento mantém o efeito e aumenta seu estágio
em um grau no começo do próximo turno. O terceiro grau exige um minuto ou ajuda
externa, como Tratamento ou Cura (Cap. 5, seção Aflição).

O motor já resolve a aplicação inicial e possui transições imutáveis de
condições, mas ainda não tinha uma operação sem consumo de ação para esse
salvamento de manutenção.

## Decisão

Adicionar `executeProgressiveAfflictionSave`, uma operação pura de sessão:

- exige o efeito `aflicao`, o extra `progressiva`, o alvo com condição ativa da
  mesma origem e um prefixo de instância explícito;
- reutiliza a resistência e as opções de estágio declaradas pelo poder;
- consulta e consome modificadores temporários compatíveis antes do salvamento;
- sucesso remove a condição ativa de primeiro ou segundo grau;
- falha eleva exatamente um estágio, independentemente de quantos graus a
  rolagem falhou, sem ultrapassar o maior estágio configurado;
- não consome ação nem altera `EncounterState`;
- terceiro grau é rejeitado como recuperação externa, sem rolagem automática.

## Invariantes

1. A aplicação inicial e o caminho não cumulativo permanecem inalterados.
2. A operação não aceita uma Aflição sem `progressiva`.
3. Somente condições da mesma origem e do mesmo alvo entram na manutenção.
4. Eventos de consumo de bônus vêm antes dos eventos de remoção/aplicação.
5. Entrada, poder, condição e sessão são tratados como imutáveis.

## Não objetivos

- Agendar automaticamente a operação dentro de `advanceEncounterTurn`.
- Modelar o minuto de recuperação, ajuda externa, Tratamento/Cura ou condição
  de terceiro grau.
- Implementar Concentração, Cumulativo + Progressiva, Grau Limitado ou
  manutenção de Enfraquecer.
