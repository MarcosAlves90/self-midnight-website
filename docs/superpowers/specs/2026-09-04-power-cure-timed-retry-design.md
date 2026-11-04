# Especificação — Retentativa temporal de Healing

## Problema

O executor de Cura já permite retentativa no mesmo turno por Esforço Extra,
mas ainda não representa a alternativa normativa de esperar um minuto após uma
falha. Sem um contrato que carregue a falha anterior, uma chamada posterior
poderia ignorar a condição da regra.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 162: se o teste de Healing falhar, é preciso esperar
  um minuto ou usar Esforço Extra para tentar novamente.
- A mesma página define a ação padrão do efeito; o encontro já representa a
  disponibilidade dessa ação por turno.

## Contrato

- `executePowerCureRetryAfterMinute` recebe o `PowerCureUseResult` falho, uma
  nova utilização compatível e `minutesElapsed` explícito.
- `minutesElapsed` deve ser finito e maior ou igual a 1.
- A tentativa anterior deve ser falha do mesmo poder, efeito, ator e alvo;
  o encontro atual deve ser o mesmo, mas em turno posterior.
- A nova utilização consome a ação normal de Cura, sem consumir Esforço Extra;
  sucesso aplica a semântica existente de Cura e falha preserva a sessão.

## Compatibilidade e limites

- `executePowerCureRetry` continua sendo a alternativa de Esforço Extra no
  mesmo turno.
- O contrato não cria relógio global, não converte minutos em rodadas e não
  registra histórico persistente; o chamador fornece o tempo e o estado atual.
- Não altera a operação especializada de Healing para terceiro grau de
  Aflição nesta fatia.

## Critério de aceite

Uma Cura falha pode ser refeita após pelo menos um minuto em turno posterior,
sem Esforço Extra; uma falha anterior inexistente, incompatível, recente ou um
intervalo insuficiente falham antes da rolagem.
