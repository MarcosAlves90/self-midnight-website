# SDD Ledger — Integração da resistência a dano com a ficha

## Escopo

Projetar Toughness/Resistência a partir da ficha no executor
`executePowerAttackWithDamageResistance`, que já conhece sessão, alvo,
modificadores temporários e consequências de dano. O executor continua
responsável pela CD do efeito e os requests legados continuam válidos.

## Fonte normativa primária

- *Mutants & Masterminds Deluxe Hero's Handbook* — PDF em inglês fornecido
  pelo usuário: Cap. 1, p. 16; Cap. 3, pp. 108–110.
- A resistance check pode resistir dano e soma d20, defesa apropriada e
  modificadores contra a CD do perigo.
- Toughness é a defesa baseada em Stamina para resistir dano direto; defesas
  derivadas devem refletir a alteração do atributo associado.

## RED

O teste focado foi escrito antes da alteração de produção. O executor acertava
o ataque, mas montava a resistência somente com `resistanceModifiers` do
caller e temporários da sessão. Com uma ficha, não havia `Resistência` derivada;
com VIG enfraquecida, a perda também não chegava ao check.

## GREEN

`PowerAttackWithDamageResistanceRequest` agora aceita `targetCharacter` opcional.
Depois de um ataque acertado, o executor reutiliza
`createCharacterSavingThrowModifier` com `save: "resistencia"`,
`use.targetId`, a sessão e a ficha. A lista da resistência é composta nesta
ordem:

1. Resistência/Toughness efetiva da ficha;
2. modificadores fornecidos pelo caller;
3. temporários consumíveis da sessão.

O caminho de miss retorna antes da projeção e do consumo. Sem ficha, o caminho
legado mantém os modificadores manuais e as consequências existentes. A CD
continua sendo `rank + 15` e não é alterada pela ficha.

## Compatibilidade e limites

- `targetCharacter` é opcional e não altera requests existentes.
- `Weaken` em Vigor é aplicado pela projeção compartilhada; a ficha de entrada
  não é mutada.
- Modificadores temporários continuam consumíveis após um acerto, e miss não
  consome nada.
- Não foram inferidos Toughness concedido por poderes, vantagens, objetos ou
  condições; esses valores ainda precisam de contratos próprios.
- A escolha de efeito, a CD e o executor sem contexto de sessão permanecem
  fora desta fatia.

## Validação

- Teste focado: 4 testes aprovados.
- Regressão do módulo: 17 testes em 2 arquivos aprovados.
- Suíte: 131 arquivos e 859 testes aprovados.
- `npm run type`: aprovado.
- `npm run lint`: 0 erros; 4 avisos preexistentes em utilitários/configuração.
- `npm run build`: aprovado; 18 rotas geradas e aviso conhecido de Edge
  Runtime.
- Prettier: arquivos da fatia formatados.
- `git diff --check`: aprovado.

## Publicação

- Implementação e testes: `fc5d215` — `feat(power-uses): project toughness in damage resistance`.
- Ledger e encerramento do plano: incluído no commit de documentação desta
  fatia.

## Próxima investigação

Avaliar outros valores de resistência que ainda dependem de entrada manual,
especialmente Toughness concedido por efeitos/Defensive Roll e consequências
de condições debilitantes, somente quando o modelo de ficha e a sessão
oferecerem fontes explícitas para eles.
