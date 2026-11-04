# Especificação: persistência da fila de Efeito Secundário no encontro

## Contexto

O PDF primário em inglês determina que `Secondary Effect` reaplica um efeito
instantâneo no fim do turno seguinte do atacante, com resistência normal, sem
novo ataque e sem acumular aplicações. O motor já possui uma fila pura e o
`advanceEncounterTurn` a transporta pelo retorno, mas ela ainda não pertence ao
estado persistido do encontro. Um caller que descarte o retorno perde o efeito;
um caller que reapresente a mesma fila depois do consumo pode repetir a
resistência.

Fonte: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 196 impressa (folha física 197).

## Decisão

- `EncounterState` recebe `secondaryEffectSchedule` opcional, preservando
  estados antigos que não possuem a chave.
- `EncounterEvent` ganha operações explícitas para substituir, enfileirar e
  consumir a fila. O estado continua imutável e a identidade existente do
  ledger continua responsável por não acumular a mesma origem/alvo.
- `advanceEncounterTurn` usa a fila do encontro como fonte principal. A opção
  de fila anterior continua aceita como migração compatível; agendas novas são
  persistidas no encontro antes da transição e agendas vencidas são removidas
  antes de serem executadas.
- O resultado mantém `secondaryEffectSchedule` para callers legados, mas o
  `encounter.secondaryEffectSchedule` passa a ser a fonte durável dentro do
  agregado.

## Invariantes

- Uma agenda só pode ser enfileirada ou consumida em encontro iniciado.
- Substituir/enfileirar valida cada agenda e não permite IDs duplicados.
- Consumir remove somente agendas com `dueTurnKey` exatamente igual ao evento.
- Reaplicar o mesmo evento de consumo não executa nem remove outra agenda.
- A execução atrasada não gasta ação, não cria ataque e não altera o build.
- A ausência da chave em um estado antigo equivale a uma fila vazia.

## Fora de escopo

Firebase/IndexedDB, histórico append-only e replay determinístico completo,
autorização do mestre, UI, geometria, alcance, cobertura e novas combinações de
extras. Esses contratos continuam em fatias próprias.

## Critérios de aceite

- Eventos de substituição, enqueue e consumo validam, clonam e preservam o
  estado quando não há mudança.
- Um encontro com agenda persistida atravessa um turno intermediário sem
  perder a fila e consome a agenda uma única vez no turno correto.
- Callers que ainda fornecem `secondaryEffectSchedule` externamente continuam
  funcionando e migram a fila para o encontro.
- Testes unitários cobrem estado antigo, duplicidade, consumo idempotente,
  turnos errados e execução dos três tipos de efeito.
