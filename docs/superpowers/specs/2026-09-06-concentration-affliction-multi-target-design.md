# Concentration Affliction em Multiattack e Split — Especificação

## Objetivo

Fechar a rejeição indevida do extra específico `concentracao-aflicao` nos
compositores de `Multiattack` e `Split`, publicando uma manutenção
independente para cada alvo efetivamente afetado.

## Autoridade normativa

- PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 149: Concentration em Aflição exige ação padrão por turno e novo
  salvamento do alvo, sem novo ataque.
- A mesma p. 149 define a CD `10 + rank`, a resistência por Fortitude/Vontade
  e a recuperação externa do terceiro grau.
- Cap. 6, p. 195: Multiattack permite atingir vários alvos na mesma ação
  padrão, com um ataque por alvo.
- Cap. 6, p. 196: Split divide o rank entre alvos e compara cada ataque com
  cada alvo no rank reduzido.

O livro descreve os extras em trechos separados. A política de emitir um
token por alvo é uma **inferência de composição**; não será criado um atalho
para manter vários alvos com uma única ação.

## Evidência do código atual

- `execute-power-attack-multiattack-affliction.ts` e
  `execute-power-attack-split-affliction.ts` rejeitam o id genérico
  `concentracao`, mas não reconhecem o extra específico
  `concentracao-aflicao`.
- O executor unitário já publica `PowerConcentrationAffliction` e mantém um
  alvo sem novo ataque.
- Multiattack já resolve ataque e resistência por alvo; Split já conserva
  `attack.rank` nos contratos de Progressive/Secondary.

## Contrato

- Cada resultado de alvo pode expor `concentration` quando houver hit e falha
  inicial em grau 1 ou 2.
- O resultado agregado expõe `concentrationAfflictions`, na mesma ordem dos
  alvos que receberam tokens.
- Multiattack captura o rank integral do efeito; Split captura o rank alocado
  ao alvo (`attack.rank`).
- O token preserva modificadores e snapshot de personagem específicos do alvo.
- Miss, resistência bem-sucedida e terceiro grau não produzem token.
- Os tokens de uma mesma ação podem compartilhar a próxima chave de turno,
  mas o chamador deve manter cada alvo separadamente; cada manutenção chama o
  executor unitário e consome uma ação padrão.

## Invariantes

- O ataque continua consumindo uma única ação padrão.
- Cada alvo mantém seu ataque, salvamento, condições, rank e token isolados.
- O generic `concentracao` continua rejeitado nestes wrappers até existir um
  contrato próprio para a falha de duração genérica.
- A manutenção continua sem teste de ataque e usa o rank capturado do token.
- Estados de encontro e sessão permanecem imutáveis para o chamador.

## Critérios de aceite

- Multiattack aceita `concentracao-aflicao` e publica um token por hit falho.
- Split aceita `concentracao-aflicao` e publica tokens com ranks reduzidos.
- Miss, resistência, terceiro grau e generic `concentracao` preservam os
  comportamentos atuais.
- A lógica de decidir se uma aplicação é mantível é compartilhada com o
  executor unitário, sem duplicação entre três produtores.
- Foco, regressão, typecheck, lint, Prettier, build e diff check são
  executados antes da publicação.

## Limites

Não implementar nesta fatia coordenação de ações para múltiplos tokens,
scheduler global, persistência/replay, autorização, UI, Homing ou Reaction.
Também não será criada uma nova semântica para a combinação simultânea com
outros extras; os campos já existentes continuam independentes.
