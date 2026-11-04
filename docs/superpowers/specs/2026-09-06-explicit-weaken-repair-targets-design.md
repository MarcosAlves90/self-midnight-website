# Design — Elegibilidade de alvo para reparo explícito de Weaken

## Contexto

O sistema já possui duas operações explícitas que podem retirar consequências
rastreadas de `Weaken`: `Restorative` restaura pontos pela graduação de Cura e
`Reversible` remove o efeito do poder como ação livre. A política `manual`
agora impede apenas a recuperação automática; ela não deve impedir essas
operações explícitas.

Na implementação atual, os dois executores especializados não usam a mesma
guarda de tipo de alvo aplicada pela Cura comum. Assim, uma operação de
`Restorative` ou `Reversible` pode alcançar um participante `object` mesmo
quando o efeito não possui `afeta-objetos`/`afeta-apenas-objetos`.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
pp. 149, 186–187 e 209 (físicas 150, 187–188 e 210), é a fonte primária:

- `Restorative` permite recuperar pontos removidos por `Weaken` com descritores
  compatíveis.
- `Incurable` exige `Persistent` para ser contra-atacado por outro poder.
- `Reversible` permite remover consequências do próprio efeito, incluindo
  reparar dano feito por `Weaken Toughness`.
- Cura não funciona em objetos sem a capacidade de recuperação própria; a
  elegibilidade de um efeito para objeto deve ser explícita.

## Evidência no código

- `power-object-target.ts` já centraliza a guarda de `afeta-objetos` e
  `afeta-apenas-objetos`, usada pela Cura comum e pelos produtores de Weaken.
- `executePowerCureRestorative` atualiza/remove o ledger, mas não chama essa
  guarda.
- `executePowerReversible` remove consequências rastreadas, mas também não
  chama essa guarda.
- `applySessionEvent` já fornece os eventos imutáveis de aplicação e remoção;
  não é necessário criar um terceiro evento de reparo.

## Decisão

1. Reutilizar `assertPowerTargetCanBeUsedOnObject` em `Restorative` e
   `Reversible`, com mensagens próprias por executor.
2. Manter `afeta-apenas-objetos` como autorização para objetos e como
   restrição contra personagens, conforme a guarda compartilhada.
3. Manter o reparo explícito independente de `recoveryPolicy`: `manual` impede
   somente a recuperação automática no avanço de turno.
4. Não inferir que todo objeto possui `Toughness`, nem converter o reparo em
   operação automática ou em catálogo de traits.
5. Preservar validação, consumo de ação, seleção por origem, descritores,
   `Incurable`/`Persistent` e formato dos eventos já existentes.

## Invariantes

- Um objeto sem modificador de alcance a objetos é rejeitado antes de consumir
  ação ou alterar a sessão.
- Um objeto com `afeta-objetos` pode ser restaurado/removido explicitamente.
- Uma entrada manual pode ser reparada explicitamente, mas permanece fora da
  recuperação automática.
- Um personagem continua elegível sem `afeta-objetos`.
- `afeta-apenas-objetos` aceita objetos e rejeita personagens.

## TDD

- RED: adicionar testes focados que falhem porque os executores atualmente
  aceitam objetos sem o modificador.
- GREEN: inserir somente a guarda compartilhada nos dois executores.
- Regressão: executar os testes focados e os gates completos do repositório.

## Fora de escopo

Persistência/replay/auditoria, UI, alteração do ledger, novo evento, inferência
de `Toughness`, geometria, alcance espacial ou políticas por trait.
