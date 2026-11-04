# Character Saving Throw Absent Ability

## Contexto

O motor já projeta as defesas de um personagem e possui `resolveSavingThrow`,
mas não existe um outcome de personagem que faça preflight de `Absent Ability`.
Com isso, um caller que monta um modificador com total `0` ainda pode rolar um
salvamento que deveria falhar automaticamente.

## Fonte primária

- PDF inglês, Cap. 3, p. 108: Vigor alimenta Toughness e Fortitude; Prontidão
  (Awareness no texto inglês) alimenta Will.
- PDF inglês, Cap. 3, p. 109: uma criatura com habilidade ausente falha
  automaticamente qualquer check que a requeira; sem Stamina não há Fortitude,
  sem Intellect/Awareness/Presence não há Will, enquanto Toughness continua
  entre as defesas possíveis para um ser sem Stamina.

O recorte atual do projeto não possui um save `Reflex`; seus salvamentos são
`fortitude`, `resistencia` (Toughness) e `vontade` (Will). Portanto, não será
criada uma categoria inexistente.

## Contrato

Adicionar `resolveCharacterSavingThrowOutcome` em `combat-resolution`.

- A entrada combina contexto do salvamento, dados do personagem, modificadores
  externos opcionais e o snapshot de sessão/participante.
- `fortitude` falha automaticamente quando a projeção da defesa expõe `VIG`
  ausente.
- `vontade` falha automaticamente quando a projeção expõe `INT`, `PRO` ou
  `PRE` ausente.
- `resistencia` permanece elegível mesmo com `VIG` ausente, pois o PDF preserva
  Toughness para seres sem Stamina.
- A falha automática retorna `kind: "automatic-failure"`, as habilidades
  ausentes e a request materializada, sem roller, `ResolutionResult`, d20 ou
  grau inventado.
- Quando nenhuma habilidade requerida está ausente, o wrapper delega ao
  `resolveSavingThrow` legado e retorna `kind: "resolved"`.
- A API legada não muda nesta fatia; integração dos outcomes em executores que
  aplicam consequências é uma fatia posterior explícita.

## Invariantes

1. A ausência é lida do estado de sessão, nunca inferida de um valor numérico
   zero ou de um campo faltante.
2. A ordem de `absentAbilities` é estável e segue a ordem do catálogo de
   defesas existente.
3. Nenhum roller é chamado no caminho automático.
4. Requests e arrays de entrada não são mutados.
5. A projeção existente continua sendo a única fonte de mapeamento entre save,
   defesa e habilidade; não duplicar a tabela dentro do wrapper.

## Fora de escopo

- Alterar `resolveSavingThrow` ou transformar `CheckModifier` em um tipo de
  falha.
- Inventar grau numérico para a falha automática.
- Refatorar todos os callers de powers/consequências nesta mesma fatia.
- Adicionar Reflex ou alterar os nomes portugueses do domínio.

## Critérios de aceitação

- Fortitude com `VIG` ausente retorna falha automática sem rolagem.
- Will com cada uma das ausências `INT`, `PRO` e `PRE` retorna falha
  automática sem rolagem.
- Resistência com `VIG` ausente delega e pode ser rolada.
- Um personagem sem ausências delega e preserva o resultado legado.
- Barrel público e testes de contrato cobrem a nova API.
