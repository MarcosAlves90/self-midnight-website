# Design: Runtime explícito de Debilitated por habilidade

## Contexto

O PDF primário em inglês descreve consequências diferentes quando uma
habilidade cai abaixo de –5: Força, Agilidade e Destreza tornam o personagem
indefeso, imóvel e atordoado; Vigor o torna moribundo e impõe –5 nos testes de
Fortitude para evitar a morte; Luta o deixa tonto, indefeso e incapaz de fazer
ataques corpo a corpo; Intelecto, Prontidão e Presença o deixam inconsciente
até recuperação. O motor já projeta condições explícitas, mas não reconhece
uma origem estruturada para essas consequências.

## Fonte normativa

- PDF primário fornecido pelo usuário, Cap. 1, p. 17: `Debilitated` é uma
  condição causada por habilidade abaixo de –5.
- PDF primário, Cap. 3, p. 109: consequências por habilidade, limite de não
  reduzir mais uma habilidade debilitada e distinção de `Absent Ability`.

## Decisão

Representar a origem como condições explícitas com IDs estáveis:

`debilitated-strength`, `debilitated-stamina`, `debilitated-agility`,
`debilitated-dexterity`, `debilitated-fighting`, `debilitated-intellect`,
`debilitated-awareness` e `debilitated-presence`.

O catálogo central mapeia cada ID para o identificador de habilidade do
personagem (`FOR`, `VIG`, `AGI`, `DES`, `LUT`, `INT`, `PRO`). Projeções apenas
consultam esse contrato; labels, idioma, componentes e alcance não criam
semântica.

## Escopo

- Expor catálogo, tipo e consulta pura de habilidades debilitadas.
- Projetar consequências de ação, movimento, awareness e defesa.
- Bloquear ataque corpo a corpo quando `LUT` está debilitada no executor de
  `PowerAttack`, que deriva o alcance do efeito usado.
- Acrescentar o modificador de –5 somente ao executor específico de teste de
  Fortitude para evitar a morte quando `VIG` está debilitado.
- Preservar compatibilidade para requests de ataque sem alcance.

## Fora de escopo

- Converter automaticamente `WeakenedTrait` em `Debilitated`: o ledger atual
  não contém o rank-base da habilidade.
- Inferir habilidade a partir de label ou texto livre.
- `Absent Ability`, que tem falha automática e efeitos próprios.
- Aliases localizados, persistência, replay, auditoria, UI e recuperação.
- Criar ou remover automaticamente a condição `moribundo`; o executor de
  Moribund continua responsável por seu ledger próprio.

## Invariantes

- A projeção é pura, determinística e participante-específica.
- Consequências físicas, mentais e de Luta não se misturam.
- `Debilitated` não recebe penalidade genérica de `Disabled` por inferência.
- A incapacidade de ataque corpo a corpo não impede ataques à distância.
- A penalidade de Vigor debilitado não vaza para Fortitude genérica.
- Condições explícitas existentes continuam tendo precedência conforme os
  projetores atuais.

## Critérios de aceite

- Cada habilidade possui catálogo e teste de mapeamento.
- `FOR`/`AGI`/`DES` projetam atordoado, indefeso e imóvel.
- `VIG` projeta atordoado, indefeso e inconsciente; Moribund recebe –5.
- `LUT` projeta tonto, indefeso e bloqueia apenas `close`.
- `INT`/`PRO` projetam inconsciente sem bloquear ação por inferência.
- Ataques `ranged` continuam permitidos quando apenas `LUT` está debilitada.
- Não há mutação do estado em nenhuma consulta ou execução rejeitada.
- Testes, typecheck, lint, Prettier, build e diff check passam.
