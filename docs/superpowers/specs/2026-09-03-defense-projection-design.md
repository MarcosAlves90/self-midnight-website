# Especificação — Projeção explícita de defesas

## Contexto

`CharacterDocument.defenses` armazena os pontos investidos pelo usuário, mas
o total exibido na ficha é a soma desses pontos com o atributo associado.
Parte dessa regra está duplicada em `AdvancedStatus`, e a camada de sessão já
possui perdas transitórias de `Enfraquecer` que ainda não chegam às defesas.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 3, pp. 109–110.
- O livro define que cada defesa se baseia em um atributo, que as graduações
  base são iguais às graduações do atributo associado e que pontos investidos
  podem elevar a defesa acima desse valor.
- O mesmo capítulo determina que alterar uma graduação de atributo altera os
  traços associados. A redução transitória do atributo vem da regra de
  `Weaken`, verificada no Cap. 6, p. 186.

## Evidência do código atual

- `src/lib/types/character.ts` documenta as cinco defesas persistidas como
  pontos investidos.
- `src/components/pages/status/advanced-status/advanced-status.tsx` calcula
  cada total localmente como atributo + pontos investidos.
- `src/modules/session-state/domain/session-state.ts` já expõe
  `getWeakenedTraitPoints` por participante e `traitId`.

## Objetivo

Criar um único adaptador de domínio, imutável e testável, que projete as cinco
defesas a partir dos atributos, pontos investidos e, opcionalmente, da sessão.
Usar o adaptador na ficha para eliminar a aritmética duplicada e preparar o
contrato para resoluções de combate que recebam uma ficha.

## Contrato

```ts
type CharacterDefenseId =
  | "aparar"
  | "esquiva"
  | "fortitude"
  | "resistencia"
  | "vontade";

interface CharacterDefenseProjectionInput {
  attributes: readonly { id: string; value: number }[];
  defenses?: Partial<Record<CharacterDefenseId, number>>;
  session?: SessionState;
  participantId?: string;
}

interface ProjectedCharacterDefense {
  id: CharacterDefenseId;
  attributeId: string;
  base: number;
  invested: number;
  weakened: number;
  total: number;
}

function projectCharacterDefenses(
  input: CharacterDefenseProjectionInput,
): Readonly<Record<CharacterDefenseId, ProjectedCharacterDefense>>;
```

Invariantes:

- `aparar → LUT`, `esquiva → AGI`, `fortitude → VIG`, `resistencia → VIG` e
  `vontade → PRO` são mapeamentos declarados; nomes livres não criam aliases.
- A perda transitória reduz apenas `base`; `invested` permanece o valor
  persistido e `total = base + invested`.
- Perdas podem levar o total a valor negativo, pois a regra do livro permite
  atributos abaixo de zero até a condição de debilitado; o adaptador não
  inventa clamp nem condição.
- Sessão e `participantId` são opcionais juntos. Se somente um for fornecido,
  a função rejeita a entrada. Sem sessão, a saída mantém o comportamento atual.
- Entradas e saída são tratadas sem mutação observável.

## Fora de escopo

- Criar automaticamente condições `debilitado`, `defenseless` ou efeitos de
  ausência de atributo.
- Reclassificar `resistencia` como Toughness ou alterar a economia existente.
- Alterar vantagens, poderes, dano, iniciativa ou alvos de combate nesta
  fatia.
- Inferir defesa de aliases como `força`, `stamina` ou nomes traduzidos.

## Critérios de aceite

1. Os cinco mapeamentos e o somatório atributo + investimento têm testes.
2. Uma perda de sessão afeta apenas a defesa cujo atributo/ID coincide e não
   altera o investimento persistido.
3. Participantes e traços distintos permanecem isolados.
4. Chamadas legadas sem sessão continuam calculando os mesmos totais.
5. A ficha usa o adaptador, e a suíte de testes, typecheck, lint, build e
   `git diff --check` passam.
