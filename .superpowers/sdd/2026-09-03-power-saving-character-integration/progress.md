# SDD Ledger — Integração da ficha em salvamentos de poderes

## Escopo

Integrar o salvamento efetivo derivado da ficha ao
`executePowerSavingThrowWithSession`, sem alterar o executor sem sessão, a
CD fornecida pelo chamador ou a forma como requests legados são resolvidos.

## Fonte normativa primária

- *Mutants & Masterminds Deluxe Hero's Handbook* — PDF em inglês fornecido
  pelo usuário: Cap. 1, p. 15; Cap. 3, pp. 109–110; Cap. 6, p. 186.
- O resistance check soma d20, defesa apropriada e modificadores contra a CD
  do perigo.
- As defesas derivam de atributos e os pontos de `Weaken` reduzem
  temporariamente o atributo afetado; a projeção precisa refletir essa perda
  no salvamento físico correspondente.

## RED

Foi criado `execute-power-saving-throw-character.test.ts` antes da alteração
de produção. O wrapper com sessão aceitava apenas modificadores externos e
temporários, portanto ignorava `targetCharacter` e não projetava `Fortitude`.
O teste capturou a lacuna em três comportamentos: composição com temporários,
projeção de VIG enfraquecida e compatibilidade sem ficha.

## GREEN

`PowerSavingThrowWithSessionRequest` agora aceita `targetCharacter` opcional.
Quando presente, `executePowerSavingThrowWithSession` reutiliza
`createCharacterSavingThrowModifier` com `rule.save`, `targetId` e a sessão.
Os modificadores são compostos deterministicamente nesta ordem:

1. salvamento derivado da ficha;
2. modificadores fornecidos pelo caller;
3. modificadores temporários consumíveis da sessão.

O wrapper retorna o request enriquecido, preservando a referência da ficha
recebida, mas não muta request, ficha ou sessão original. A sessão retornada
continua sendo a saída de `consumeTemporaryModifiersForCheck`, e temporários
consumidos seguem sendo removidos.

## Compatibilidade e limites

- Sem `targetCharacter`, a lista de modificadores e o resultado legado
  permanecem inalterados.
- A CD continua explícita no request; nenhuma CD é recalculada.
- `rule.save` permanece obrigatório e explícito; o efeito não escolhe o tipo
  de resistência automaticamente.
- O executor sem sessão, a seleção de salvamento na UI e outros chamadores
  ainda precisam fornecer a ficha/integração explicitamente quando adotarem
  este contrato.
- Não foram inferidos Toughness, condições ou outros efeitos de poder nesta
  fatia.

## Validação

- Teste focado: 3 testes aprovados.
- Suíte: 130 arquivos e 855 testes aprovados.
- `npm run type`: aprovado.
- `npm run lint`: 0 erros; 4 avisos preexistentes em utilitários/configuração.
- `npm run build`: aprovado; 18 rotas geradas e aviso conhecido de Edge
  Runtime.
- Prettier: arquivos da fatia formatados.
- `git diff --check`: aprovado.

## Publicação

- Implementação e testes: `6274f9f` — `feat(power-uses): project character saves in session`.
- Ledger e encerramento do plano: incluído no commit de documentação desta
  fatia.

## Próxima investigação

Verificar os demais executores de poder que ainda recebem apenas valores
manuais — especialmente resistência a dano/Toughness e consequências de
condições — e integrar somente onde houver contexto suficiente de ficha e
sessão, preservando os contratos legados.
