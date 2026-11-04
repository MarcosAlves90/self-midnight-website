# Design: ledger de concentração de Aflição

## Contexto

O PDF inglês, Cap. 6, p. 149, define que `Concentration` em Aflição exige
uma ação padrão do usuário a cada turno e um novo salvamento do alvo, sem novo
ataque. O motor já cria `PowerConcentrationAffliction` e executa a manutenção,
mas o token ainda fica somente no resultado do executor.

## Objetivo

Persistir e reproduzir tokens ativos de concentração de Aflição no
`EncounterState`, sem transformar a fila em um scheduler automático e sem
duplicar a resolução de salvamento.

## Contrato

- `EncounterState.concentrationAfflictions` é uma lista opcional de tokens.
- `replace-concentration-afflictions` reconcilia a lista completa.
- `enqueue-concentration-afflictions` insere ou substitui ocorrências pela
  identidade determinística do token.
- `remove-concentration-affliction` remove uma identidade explícita.
- Todo evento exige encontro iniciado, token válido e ator/alvo participantes.
- A identidade usa `encounterId`, ator, alvo, poder, efeito e
  `conditionInstanceIdPrefix`; ocorrências duplicadas são rejeitadas.
- O journal existente transporta os eventos sem uma versão paralela.

## Limites

- Não há manutenção automática, consumo de ação, relógio global ou expiração.
- Weaken e Nulificar continuam com seus contratos próprios.
- Não há Firebase, autenticação, UI ou adapter remoto nesta fatia.
- Estados/journals legados sem a propriedade continuam válidos.

## Aceite

1. Token válido pode ser enfileirado, substituído e removido sem mutar a
   entrada.
2. Identidades iguais reconciliam a ocorrência em vez de duplicá-la.
3. Actor/alvo ausentes e tokens inválidos falham antes da mutação.
4. Journal serializa e reproduz os três eventos.
5. O executor de manutenção continua sendo o único local que rola,
   consome ação e aplica a consequência.
