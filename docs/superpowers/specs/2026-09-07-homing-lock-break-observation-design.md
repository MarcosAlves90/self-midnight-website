# SDD: observação explícita de quebra do lock de Homing

## Problema

O livro permite que ocultação efetiva, Countered antes do acerto ou acerto em
outro alvo encerrem as tentativas restantes de Homing (PDF inglês, Cap. 6,
p. 193). O motor já aceita `homingBreakReason` no request inicial e recusa um
retry marcado, mas não possui um evento para representar a observação depois
que o retry foi persistido. Os validators dos schedules rejeitam requests com
esse campo, portanto editar a request não é uma forma válida de cancelar a
fila.

## Objetivo

Representar a quebra observada do lock como evento de domínio/replay, remover
somente as ocorrências explicitamente indicadas e deixar o scheduler continuar
sem inferir sentidos, ocultação, Countered, troca de alvo ou geometria.

## Fonte normativa

- PDF inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 193: Homing usa o mesmo sentido acurado; ocultação
  efetiva pode quebrar o lock; Countered antes do acerto e alvo diferente
  encerram as chances restantes.
- Cap. 6, p. 195: as checagens iniciais de Multiattack continuam
  independentes por alvo. O evento não colapsa essas checagens.

## Decisão

Adicionar `break-homing-locks` com uma observação:

```ts
{
  reason: "concealment" | "countered" | "different-target",
  occurrences: [
    { kind: "single" | "damage" | "affliction" | "weaken", scheduleId }
  ]
}
```

O reducer valida a observação, remove as ocorrências pelos IDs exatos e retorna
o mesmo estado quando uma ocorrência já não está pendente. A família faz parte
da identidade para impedir colisão de IDs entre schedules especializados.
Uma ocorrência pode ser selecionada sem remover as demais; se uma adjudicação
afetar todos os alvos, o chamador envia todos os IDs observados.

O evento não altera a request, não grava um `homingBreakReason` dentro de um
schedule válido, não cria um novo campo no `EncounterState` e não decide se o
fato observado ocorreu. O journal já persiste `EncounterEvent` como objeto
estruturado; replay aplica a mesma remoção.

## Invariantes

- Razão, família, ID e lista de ocorrências são validados antes de qualquer
  mutação.
- IDs repetidos dentro da mesma família são rejeitados para manter a
  observação determinística.
- A operação é imutável e idempotente para IDs já removidos.
- Schedules persistentes unitários e os três schedules multi-alvo seguem
  válidos após o cancelamento; a união versionada usa os mesmos campos
  especializados.
- O próximo avanço nunca tenta executar uma ocorrência removida.

## Fora do escopo

- Inferir sentidos, cobertura, ocultação ou Countered a partir da ficha.
- Selecionar automaticamente novo alvo.
- Resolver autorização, UI ou duas ações estruturalmente indistinguíveis sem
  `occurrenceId` durável.
- Reinterpretar a regra de Multiattack ou a contagem de Homing.

## Critérios de aceite

- RED reproduz a impossibilidade de cancelar um schedule válido após uma
  quebra observada.
- GREEN cobre as quatro famílias, cancelamento parcial, razão inválida,
  ocorrência desconhecida, não mutação, serialização e replay.
- O avanço de turno ignora a ocorrência removida e não chama o roller.
- A regressão completa permanece verde e `origin/main` não é alterada.
