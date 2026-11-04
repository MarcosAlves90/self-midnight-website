# Design: identidade de grupo para retries Homing multi-alvo

## Contexto

O motor já preserva `occurrenceId` para distinguir a ocorrência persistida de
cada alvo. Entretanto, duas ações Homing multi-alvo estruturalmente iguais
podem aparecer no mesmo turno com o mesmo ator, poder, efeito, conjunto de
alvos e `nextTurnKey`. O agrupamento atual as trata como uma única ação:
executa uma vez e propaga o orçamento compartilhado para todos os alvos,
descartando silenciosamente a segunda ação.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Capítulo 6,
p. 193, define que Homing concede tentativas adicionais em turnos seguintes,
uma por rodada, e que o usuário pode realizar outras ações. A mesma seção
determina que perder o lock por ocultação, ser contrariado antes do acerto ou
atingir outro alvo elimina as chances restantes.

Esta fatia não altera essas regras. Ela corrige somente a identidade técnica
usada para manter o orçamento de uma ação multi-alvo durante a persistência e
o retry.

## Decisão

Adicionar `groupId?: string` aos três tipos de schedule multi-alvo (Dano,
Aflição e Enfraquecer), aos respectivos options de execução e ao envelope
interno de retry.

- `groupId` identifica a ação multi-alvo lógica compartilhada por seus alvos.
- `occurrenceId` continua identificando a ocorrência/lock de um alvo.
- O agrupamento inclui `groupId` quando fornecido, mas não inclui
  `occurrenceId`.
- Schedules antigos sem `groupId` continuam usando o agrupamento estrutural
  existente. Isso preserva compatibilidade com dados já persistidos.
- Constructors aceitam o novo parâmetro depois de `occurrenceId`, sem alterar
  a posição dos argumentos existentes.
- `groupId` não participa da unicidade de ocorrências, pois vários alvos da
  mesma ação devem compartilhar o mesmo valor.

## Invariantes

1. Dois retries com o mesmo `groupId` e mesma assinatura estrutural consomem
   uma única tentativa da ação e reencaminham o orçamento para cada alvo.
2. Dois retries com `groupId` diferentes são processados como ações
   independentes, mesmo que todo o restante seja igual.
3. Requeue preserva `groupId`, `occurrenceId` e `id` de cada alvo.
4. `groupId` ausente ou vazio é rejeitado somente quando a propriedade for
   serializada; a ausência continua válida para legados.
5. Estados copiados pelo encounter state não perdem o campo novo.

## Não escopo

- Não recalcula custo do extra Homing.
- Não altera o limite de uma tentativa por rodada.
- Não muda resolução de ataque, resistência, lock break ou Multiattack.
- Não cria migração obrigatória para estados legados.

## Riscos e compatibilidade

O risco principal é um produtor gerar valores diferentes para alvos da mesma
ação. A API documenta `groupId` como valor compartilhado; testes cobrem a
preservação e a separação. A ausência do campo mantém o comportamento legado,
reduzindo risco de quebra em payloads antigos.
