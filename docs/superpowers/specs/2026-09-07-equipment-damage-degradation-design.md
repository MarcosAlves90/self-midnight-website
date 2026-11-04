# SDD — Degradação de Equipment por dano

## Objetivo

Representar a consequência incremental de dano em Equipment sem transformar
munição, combustível ou durabilidade em contabilidade automática. Cada dano
deve registrar exatamente uma perda de Feature ou um `-1` de circunstância,
preservando o estado no ledger de ciclo de vida.

## Fonte normativa

O PDF inglês afirma que Equipment danificado perde efetividade: a cada dano o
item perde uma Feature ou sofre penalidade circunstancial de `-1` em checks que
o envolvam; a penalidade é eliminada quando o item é reparado. Reparar requer
um teste de Technology, e um reparo improvisado pode restaurar temporariamente
o item (Cap. 7, p. 213). A mesma página trata falha por munição/combustível como
complicação dramática, fora de contabilidade contínua.

## Decisão de fronteira

Esta fatia adiciona apenas o fato adjudicado de degradação ao ledger puro. O
caller escolhe `feature-loss` ou `circumstance-penalty` depois de resolver o
dano. O domínio não calcula dano de objeto, não escolhe a Feature concreta,
não executa Technology, não cria reparo improvisado e não altera `CharacterAsset`.

## Contrato

- `EquipmentDamageState` guarda contagens acumuladas de Features perdidas e
  penalidade circunstancial.
- `damage-equipment` adiciona exatamente uma unidade em um dos dois e cria ou
  atualiza a entrada `damaged`.
- Uma entrada antiga `damaged` sem detalhes continua válida e começa com
  contagens zero, preservando compatibilidade com o ledger anterior.
- Equipment `lost` ou `destroyed` não pode receber novo dano antes de ser
  restaurado.
- `restore-equipment` continua removendo a entrada inteira; o próximo slice
  definirá quando uma Technology bem-sucedida ou jury-rigged pode fazer isso.
- Devices continuam excluídos e o journal mantém a versão do envelope, pois a
  estrutura de record não mudou e eventos antigos continuam reproduzíveis.

## Não objetivos

- Não implementar Technology, perícias, graus de sucesso ou duração de
  jury-rigged repair.
- Não escolher Feature por nome, não aplicar a penalidade automaticamente em
  checks e não mudar poderes, armas, armaduras ou UI.
- Não adicionar munição, combustível, cargas, preço ou cronômetro.

## Validação

RED deve cobrir dano inicial, acumulação nos dois modos, imutabilidade,
preservação de entradas legadas, lost/destroyed, Device e dados inválidos.
GREEN deve reutilizar o mesmo ledger, journal, autorização e adapters de
catálogo já existentes.
