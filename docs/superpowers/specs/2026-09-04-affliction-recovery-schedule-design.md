# Especificação: agendamento de recuperação de Aflição

## Objetivo

Executar salvamentos normais de recuperação automaticamente na transição de
turno, usando o participante cujo turno terminou como alvo do agendamento.

## Evidência normativa

O livro em inglês de Mutants & Masterminds Deluxe Hero's Handbook estabelece
que o alvo tenta remover Aflições de primeiro e segundo grau ao fim de cada
turno (Cap. 6, p. 149). A manutenção Progressiva tem temporalidade própria e
continua separada.

## Contratos e invariantes

- `afflictionRecoverySaves` é indexado pelo participante que encerra o turno.
- Cada request agendado deve apontar para a mesma chave do mapa.
- O salvamento não consome ação do encontro.
- O roller recebe o request original e é chamado somente quando o alvo encerra
  o turno; sem roller, a resolução usa o padrão existente.
- A lista de resultados da transição é sempre retornada, inclusive vazia.
- Validação de agenda ocorre antes de avançar o encontro.
- `progressiveAfflictionSaves` continua indexado pelo participante que inicia o
  turno, sem mudança de comportamento.

## Fora de escopo

- Escolher automaticamente quais Aflições estão ativas.
- Recuperação de terceiro grau, Tratamento, Cura ou auxílio externo.
- Alterar duração, resolução ou consumo de modificadores da operação normal.

## Critérios de aceite

1. Ao avançar de Alice para Bob, um request agendado para Alice é executado.
2. O request não é executado ao avançar de Alice para Bob quando está indexado
   apenas em Bob.
3. O encontro não perde ações por causa do salvamento.
4. Chave e `targetId` incompatíveis são rejeitados antes da transição.
5. A agenda Progressiva existente mantém seus testes e semântica.
