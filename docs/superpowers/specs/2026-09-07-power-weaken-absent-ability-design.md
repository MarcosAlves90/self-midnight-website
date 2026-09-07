# Design: Absent Ability no Weaken de alvo único

## Contexto

O PDF inglês do Mutants & Masterminds Deluxe Hero's Handbook define que uma
criatura sem uma habilidade falha automaticamente qualquer check que a exija
(Cap. 3, p. 109). Weaken usa Fortitude por padrão ou Will quando o extra de
Resistência Alternativa está presente (Cap. 6, p. 186 e regra geral de
salvamentos). A fonte não atribui um grau numérico a essa falha automática.

O executor de Weaken já separa ataque, resistência e perda de pontos, mas não
recebe a ficha do alvo e sempre cria uma resolução de resistência depois do
acerto. Affliction já possui um boundary paralelo `...Outcome` que evita d20,
resolução sintética e consequência quando a habilidade está ausente.

## Decisão

- adicionar `targetCharacter` opcional ao request de Weaken;
- usar a projeção existente de salvamento para incluir o modificador da ficha
  no caminho normal e detectar Fortitude/Will ausente;
- criar `executePowerAttackWithWeakenOutcome` como API paralela, preservando a
  API legada e seus consumidores;
- executar o ataque exatamente uma vez;
- em miss, retornar o resultado legado sem resistência;
- em hit com habilidade ausente, consumir somente os modificadores temporários
  da resistência e retornar `automatic-failure`, sem rolar resistência, sem
  criar `SavingThrowResolution`, sem aplicar perda e sem criar agendas
  Progressive/Secondary;
- manter Damage fora desta fatia: o modelo atual trata Toughness/Resistência
  como resistência de dano e a projeção compartilhada não declara falha
  automática para esse salvamento.

## Invariantes

1. O ataque usa o contrato atual de ação, alcance, sessão e Homing.
2. Um miss nunca consome uma rolagem de resistência.
3. A falha automática não inventa grau, perda ou traço enfraquecido.
4. `targetCharacter` é opcional para compatibilidade; sem ele o caminho
   permanece o executor legado.
5. Os eventos de modificadores temporários são consumidos no máximo uma vez e
   a entrada original permanece imutável.

## Não escopo

Multiattack, Split, Homing retry, Secondary Effect, Progressive/Concentration,
Damage e integração de caller/UI ficam para fatias próprias. A autorização da
ficha e a persistência continuam fora do domínio puro.

## Verificação

- RED: testes de hit automático, miss sem resistência, ficha elegível com
  resistência normal, Will alternativo e imutabilidade.
- GREEN: implementação e export público.
- Regressão: power-uses/session/combat resolution, typecheck, lint, Prettier,
  build e diff check.
