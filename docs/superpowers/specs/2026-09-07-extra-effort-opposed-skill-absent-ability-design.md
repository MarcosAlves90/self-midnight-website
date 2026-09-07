# Esforço Extra em perícia oposta: Absent Ability

## Fonte primária

- PDF inglês, Cap. 1, p. 14: em checks opostos ambos os lados rolam, o maior
  resultado vence; empate favorece o maior bônus e, se os bônus forem iguais,
  há desempate por d20.
- PDF inglês, Cap. 1, p. 19: Esforço Extra é declarado como ação livre, uma
  vez por turno, e o benefício `Bonus` melhora um check.
- PDF inglês, Cap. 3, p. 109: quem não possui uma habilidade falha
  automaticamente qualquer check que a exija.

## Evidência no código atual

- `executeExtraEffortOpposedSkill` aplica o modificador somente ao lado
  selecionado, mas chama `resolveOpposedCharacterSkillCheck`, o resolver
  legado que não executa o preflight de ausência.
- `resolveOpposedCharacterSkillCheckOutcome` já preflighta os dois lados,
  evita rolagens e define `winner: "first"`, `"second"` ou `"none"` quando há
  falhas automáticas.

## Gap e objetivo

Fazer o caller de Esforço Extra usar o outcome de perícia oposta e fornecer a
sessão pós-consumo aos dois lados. Assim, a habilidade ausente de qualquer
participante é reconhecida sem d20, inclusive quando o participante ausente
não é o usuário do bônus.

## Decisão de fronteira

- Incluído: executor, tipos públicos, teste de domínio e asserção do barrel.
- Mantido para a próxima fatia: `Teamwork`, que agrega graus de líder e
  ajudantes e possui uma política de falha diferente.
- O evento de Esforço Extra continua consumido antes do preflight, preservando
  o contrato do executor comum e a decisão documentada na fatia de Skill.
- Não há ficha completa de exemplo; os participantes registrados nos testes
  são fixtures mínimas para provar a interação.

## Invariantes observáveis

1. O bônus aparece somente no lado selecionado.
2. Habilidade ausente no lado selecionado retorna falha automática, não rola
   nenhum lado e declara o lado oposto como vencedor.
3. Habilidade ausente no lado não selecionado também impede a rolagem e faz o
   lado selecionado vencer.
4. Habilidades ausentes nos dois lados não produzem vencedor numérico.
5. O evento de Esforço Extra e a fadiga pendente permanecem na sessão
   retornada; a sessão e a request de entrada permanecem imutáveis.
6. Quando ambos os lados são elegíveis, resultado, empate e desempate continuam
   iguais ao resolver anterior.

## Critérios de aceitação

- O resultado público é `CharacterOpposedSkillCheckOutcome`.
- Há RED/GREEN para ausência no lado selecionado, no lado adversário e nos dois
  lados; nenhum roller é chamado nesses caminhos.
- A suíte focada, related, completa, typecheck, lint, build, Prettier e diff
  check passam.
- Obsidian registra a regra, a inferência de vencedor, o consumo do benefício,
  os testes, os limites e o próximo passo sem catalogar fichas de exemplo.

## Incerteza registrada

O PDF define checks opostos e falha automática separadamente, mas não descreve
textualmente o resultado de um check oposto em que um ou ambos os lados não
possuem a habilidade requerida. O vencedor por ausência e o `winner: "none"`
para falha dupla são uma decisão explícita do contrato de outcome já existente,
não uma citação literal adicional do livro.
