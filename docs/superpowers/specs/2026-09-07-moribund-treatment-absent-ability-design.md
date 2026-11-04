# Design: falha automática de Absent Ability no Treatment de Moribundo

## Problema

O PDF inglês define que seres sem uma habilidade falham automaticamente
qualquer check que a requeira (Cap. 3, p. 109). A tabela de Skills e a seção
Treatment definem Treatment como baseado em Intellect e estabilização como
check CD 15 (Cap. 4, p. 128). O executor de Moribundo possuía a sessão, mas
chamava o resolver legado sem `session`/`participantId`, permitindo d20 para
um ator sem `INT`.

## Decisão

- Usar `resolveCharacterSkillCheckOutcome` no boundary de Moribundo.
- Encaminhar a sessão e o `actorId` ao request de Skill.
- Representar explicitamente `resolved` ou `automatic-failure` no resultado,
  sem fabricar `ResolutionResult` ou d20 para a falha automática.
- Tratar ambos os outcomes como não estabilizados; somente um resolved com
  sucesso remove a condição Moribundo.

## Invariantes

1. Actor sem `INT` falha antes do roller e não remove Moribundo.
2. Actor elegível mantém CD 15, modificadores, d20 e estabilização existentes.
3. A sessão e o request de entrada continuam imutáveis.
4. Rank baixo, `Debilitated` ou ausência de outra habilidade não são tratados
   como ausência de Intellect.

## Fora de escopo

- Treatment de doença/veneno e recuperação de Aflição, que possuem callers
  próprios;
- alteração do resolver matemático genérico, UI, journal, Firebase ou ficha de
  exemplo;
- novas regras sobre ferramentas, ação padrão ou recuperação além do contrato
  já existente.

## Validação

- RED: actor registrado com `INT` ausente ainda rola e retorna resolução legada.
- GREEN: usar o outcome discriminado existente e cobrir sucesso, falha,
  ausência automática, não mutação e preservação do caminho elegível.
- Regressão: consequências de combate, skill-resolution e suíte completa.
