# Power Affliction Automatic Failure — Design Spec

## Context

`executePowerSavingThrowWithAffliction` usa o executor legado e sempre acessa
`use.execution.resolution` para escolher/aplicar um estágio. Com `targetCharacter`
e uma habilidade necessária ausente, o salvamento deve falhar sem rolagem, mas a
fonte não fornece um grau numérico para escolher a condição.

## Fonte normativa

- PDF inglês, Cap. 3, p. 109: uma habilidade ausente faz o personagem falhar
  automaticamente em qualquer check que a requeira.
- PDF inglês, Cap. 6, p. 149: Affliction escolhe condições conforme um, dois ou
  três graus de falha; sucesso não produz efeito.

## Contrato proposto

Adicionar `executePowerSavingThrowWithAfflictionOutcome` como API paralela:

- `kind: "resolved"` contém o resultado atual, com resolução e aplicação de
  estágio inalteradas;
- `kind: "automatic-failure"` contém o uso de power automático, os estágios
  derivados e `application: null`, sem resolução, d20 ou condição aplicada;
- a ação e os modificadores temporários são consumidos pelo boundary de sessão;
- o resultado explicita `consequence: "not-applied"` porque o PDF não define o
  grau que selecionaria uma condição neste caso;
- a API antiga permanece com o tipo e comportamento atuais.

## Invariantes

1. Opções inválidas de Affliction falham antes de consumir ação ou temporários.
2. O ramo automático não chama roller nem `applyAfflictionStage`.
3. Resistance/Toughness ou fichas elegíveis delegam ao caminho legado e aplicam
   o estágio normalmente.
4. Nenhum grau sintético, condição padrão ou consequência implícita é criado.
5. Request e power permanecem imutáveis.

## Fora de escopo

- migrar ataques, multiattack, split, homing, Damage ou Weaken;
- decidir uma condição padrão para falha automática;
- alterar recuperação, concentração ou schedules de Affliction.

## Aceite

- testes TDD cobrem falha automática sem roller/condição, ação/temporários,
  caminho elegível e export público;
- testes existentes de Affliction continuam passando;
- typecheck, lint, Prettier, build, suíte integral e diff check passam.
