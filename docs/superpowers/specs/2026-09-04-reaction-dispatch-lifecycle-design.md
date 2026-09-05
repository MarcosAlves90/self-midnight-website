# Especificação: ciclo de vida do dispatch de Reaction

## Contexto

O ledger já registra intents de dispatch uma única vez, mas todos os registros
parecem sempre prontos para consumo. Uma camada de execução futura precisa
distinguir o que ainda aguarda tratamento do que já foi finalizado, sem colocar
rolagem, autorização ou prioridade dentro do reducer do encontro.

Fonte normativa: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). A Reaction ativa automaticamente na ocorrência da circunstância específica, inclusive fora do turno; o ciclo de retries e execução é uma decisão de infraestrutura da plataforma.

## Decisão

- Adicionar status `pending`/`completed` ao registro de dispatch; registros
  antigos sem status são normalizados como `pending`.
- Expor uma consulta pura que devolve apenas intents pendentes em ordem
  determinística por ID, sem inferir prioridade de jogo.
- Adicionar evento explícito para marcar IDs como concluídos após uma camada
  externa terminar sua execução autorizada.
- Tornar o evento de conclusão idempotente; concluir novamente um ID já
  concluído não altera o estado.
- Manter o evento de registro compatível com payloads antigos sem status e
  preservar a regra de que retry de registro não reabre um intent concluído.

## Critérios de aceite

- Novo dispatch aparece como `pending` e é selecionável.
- Seleção retorna somente pendentes e é estável mesmo quando a ordem do mapa
  de estado muda.
- Conclusão remove o intent da seleção sem apagar seu histórico mínimo.
- Repetir conclusão é no-op; IDs inexistentes falham sem mutar.
- Estados persistidos da fatia anterior, sem `status`, continuam selecionáveis.

## Fora de escopo

Execução de poderes, consumo de ação, autorização, prioridade entre múltiplas
Reactions, janela, interrupção, expiração, persistência remota, replay de
efeitos, interpretação de descrição textual e UI.
