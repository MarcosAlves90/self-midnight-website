# Design: execução de Nulificar

**Data:** 2026-09-04  
**Status:** aprovado para implementação incremental

## Contexto

O catálogo já descreve `nulificar` como um efeito de controle à distância,
mas o motor de uso de poderes ainda não executa a resolução específica desse
efeito. Isso deixa a ficha capaz de armazenar o poder, porém sem representar a
ação que o jogador precisa resolver na mesa.

## Fonte normativa

Fonte primária: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link).

- Capítulo 6, seção _Countering_, pp. 147–148: uma tentativa normal de
  contra-ataque usa uma ação padrão e testes opostos de efeito.
- Capítulo 6, seção _Nullify_, pp. 173–174: Nulificar usa ação padrão e
  alcance à distância; primeiro exige um ataque para atingir o alvo e então um
  teste oposto entre a graduação de Nulificar e a maior graduação do efeito ou
  Vontade do usuário. Em caso de sucesso, o efeito é desligado e pode ser
  reativado normalmente.
- A mesma seção distingue o alvo usuário do alvo sujeito do efeito: contra o
  sujeito, a oposição usa a graduação do efeito. Também registra que efeitos
  inatos não podem ser Nulificados.

Este documento não reproduz o texto do livro; os pontos acima são uma
paráfrase operacional para implementação.

## Objetivo da fatia

Adicionar um executor puro para o uso normal de Nulificar, composto por:

1. ataque à distância usando o executor de ataque já existente;
2. somente se o ataque atingir, teste oposto usando `d20 + graduação` de
   Nulificar contra a resistência normativa do alvo;
3. resultado explícito `miss`, `not-nullified` ou `nullified`.

O executor não mutará a lista de efeitos do alvo. `nullified` é uma decisão
resolvida que um adapter/estado de efeitos poderá aplicar posteriormente. Isso
evita esconder uma mutação sem contrato de persistência, duração ou reativação.

## Contrato proposto

`PowerNullifyUseRequest` reutiliza `PowerAttackUseRequest` em `use` e recebe:

- `targetEffect.effectId`: identificador do efeito alvo;
- `targetEffect.effectRank`: graduação do efeito alvo;
- `targetEffect.targetRole`: `user` ou `subject`;
- `targetEffect.targetWill`: obrigatório quando `targetRole` é `user`;
- `counterModifiers` e `targetModifiers`: modificadores contextuais explícitos,
  ambos opcionais e sem mutação.

Para `user`, a resistência base é `max(effectRank, targetWill)`. Para
`subject`, a resistência base é `effectRank`. O resultado carrega o ataque e,
quando aplicável, o `OpposedCheckResolution` para auditoria e apresentação.

## Invariantes e validação

- `use.rule.effectId` deve ser `nulificar` e sua ação deve continuar sujeita às
  validações existentes do executor de ataque.
- O perfil efetivo do efeito deve manter ação padrão e alcance à distância;
  overrides incompatíveis são rejeitados antes da rolagem.
- IDs não podem ser vazios; graduações devem ser inteiros não negativos;
  Vontade deve ser finita; listas de modificadores devem ser arrays válidos.
- Um ataque que falha não consome rolagens do teste oposto.
- O executor não altera `EncounterState`, `Power`, request ou listas de
  modificadores.
- O teste oposto usa `kind: "pericia"` nos dois lados para não introduzir
  efeitos de 1 natural/20 natural de um ataque no teste de resistência.

## Fora de escopo

- aplicação persistente de `nullified`, reativação e duração do desligamento;
- validação de descritores e compatibilidade entre efeitos;
- `Inato`, `Broad`, `Area`, `Concentration`, `Simultaneous`, `Effortless`,
  `Precise`, `Randomize`, `Selective`, `Sustained`, `Side Effect` e demais
  extras/flaws;
- contra-ataque automático/reação, herói gasto para contra-atacar
  instantaneamente e regras de geometria/linha de efeito;
- UI ou armazenamento.

## Critérios de aceite

- Um ataque que erra retorna `miss`, não executa o teste oposto e consome a
  ação conforme o executor de ataque.
- Um perfil configurado com ação diferente de padrão ou alcance diferente de
  distância falha antes de qualquer rolagem.
- Um ataque que acerta compara a graduação de Nulificar com a resistência
  correta para usuário e sujeito.
- O vencedor do teste oposto produz `nullified` ou `not-nullified` de forma
  determinística sob roller injetado.
- O dispatcher público aceita `kind: "nullify"` sem quebrar os tipos de ataque
  e salvamento existentes.
- Testes focados, regressão completa, typecheck, lint e build passam.
