# Plano — Boundary de aplicação do check de reparo de Equipment

## Tarefa 1 — RED do boundary

- Criar testes para Equipment normal, jury-rigged, sessão e integração com o
  resolver de personagem.
- Cobrir asset ausente, Device, participante vazio e imutabilidade.

## Tarefa 2 — GREEN da composição

- Implementar `prepareEquipmentRepairCheck` em `equipment-repair/application`.
- Reutilizar `findCharacterAsset`, o plano de check e `CharacterSkillCheckRequest`.
- Encaminhar sessão/participante apenas como par para respeitar o contrato do
  resolver e manter o módulo puro.

## Tarefa 3 — Gate e documentação

- Rodar foco, regressão, typecheck, lint, Prettier, diff check e build.
- Atualizar Obsidian com o boundary, fontes, commit e limites.
- Publicar em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar quando um caller puder preparar uma rolagem de Technology para um
Equipment real da ficha sem duplicar validação de asset ou modifiers, deixando o
resultado e a aplicação do evento para uma próxima fatia.
