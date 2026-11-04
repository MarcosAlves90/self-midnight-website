# Especificação: catálogo de tipos de ocorrência de reação

## Problema

O contrato de reação aceita `kind` como string livre. Isso preserva extensões,
mas não oferece uma fonte canônica para editores, importação, UI e produtores
automáticos descobrirem os eventos que o motor já conhece.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 195: Reaction é ativada quando sua circunstância
  específica ocorre; o exemplo mostra uma aura de Damage disparada quando o
  personagem é tocado.
- A regra descreve a circunstância em termos escolhidos ao configurar o efeito;
  portanto o catálogo da plataforma organiza eventos técnicos, mas não pretende
  esgotar a linguagem narrativa do livro.

## Contrato

- `encounterReactionTriggerCatalog` expõe definições imutáveis para
  `attacked`, `touched` e `damaged`.
- Cada definição possui `kind`, `label` e `description`; a busca é centralizada
  por `getEncounterReactionTriggerDefinition`.
- `isKnownEncounterReactionTriggerKind` identifica somente os tipos canônicos.
- O executor de ataque usa a constante catalogada de `attacked`, evitando que a
  fonte automática diverja do vocabulário público.
- `EncounterReactionTrigger.kind` continua sendo `string`: tipos customizados
  existentes não quebram e ainda podem ser comparados literalmente.
- O catálogo é somente descoberta/metadado nesta fatia; não valida matching,
  origem/alvo, prioridade, interrupção, expiração ou autorização.

## Compatibilidade e limites

- A adição não rejeita `kind` desconhecido nem altera estados persistidos.
- `damaged` é um evento técnico catalogado para futura emissão após a resolução
  de dano; esta fatia não o produz automaticamente.
- Não há seleção de múltiplas reações, fila, consumo, janela, histórico,
  persistência, migração ou UI.

## Critério de aceite

Consumidores conseguem listar e consultar os três tipos canônicos, o produtor de
ataque usa o mesmo catálogo para emitir `attacked`, e um trigger customizado
continua aceito pelo contrato legado.
