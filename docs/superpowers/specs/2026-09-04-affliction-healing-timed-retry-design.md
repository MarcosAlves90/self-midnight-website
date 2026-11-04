# Especificação — Retentativa temporal de Healing para Aflição

## Problema

O adaptador especializado que usa Cura/Healing para encerrar terceiro grau de
Aflição já resolve sucesso e falha, mas uma falha ainda não pode ser retomada
com o minuto de espera previsto para Healing. A retentativa precisa conservar a
identidade da Aflição para não aplicar o resultado a outra fonte.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 162: depois de falhar em Healing, é necessário esperar
  um minuto ou usar Esforço Extra para tentar novamente.
- Cap. 6, p. 149: Healing é uma forma de ajuda externa contra CD `10 + rank`
  para recuperar terceiro grau de Aflição.

## Contrato

- `executePowerCureAfflictionRecoveryRetryAfterMinute` recebe o resultado falho
  do adaptador especializado, uma nova utilização compatível e
  `minutesElapsed` explícito.
- Exige pelo menos um minuto, o mesmo encontro em turno posterior, o mesmo
  poder/efeito de Cura, ator, alvo e poder/efeito de Aflição.
- Delega a nova tentativa ao executor especializado, consumindo somente a
  ação declarada; sucesso remove a mesma fonte e falha preserva a sessão.

## Compatibilidade e limites

- A retentativa genérica e a retentativa por Esforço Extra permanecem APIs
  separadas.
- Não é criado relógio global, histórico persistente ou retentativa por
  Esforço Extra para o adaptador especializado nesta fatia.

## Implementação

- `PowerCureAfflictionRecoveryTimedRetryRequest` e seu resultado preservam o
  resultado falho, a nova utilização e os estados atualizados.
- A validação ocorre antes do roller: falha especializada, pelo menos um
  minuto, encontro compatível em turno posterior e identidade completa de
  Cura/Aflição.
- A execução delega a `executePowerCureAfflictionRecovery`, mantendo a CD
  `10 + rank`, a remoção pela fonte e o consumo de ação já existentes.

## Critério de aceite

Uma falha de Healing contra terceiro grau pode ser refeita após um minuto em
turno posterior e encerra apenas a Aflição vinculada; entradas incompatíveis,
tempo insuficiente e turno não avançado falham antes da rolagem.
