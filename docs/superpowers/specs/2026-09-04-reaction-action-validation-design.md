# Especificação: validação de ação compatível com Reaction

## Contexto

O PDF primário em inglês descreve `Reaction` como um extra que muda uma ação
padrão ou livre para uma reação. Depois do cálculo contextual de custo, ainda
era possível manter a instância do extra em efeitos cuja ação efetiva fosse
movimento, reação ou nenhuma.

Fonte: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).

## Decisão

- Expor `getPowerReactionActionViolations` no domínio de poderes.
- Avaliar a ação efetiva por `getPowerEffectProfile`, incluindo
  `effectOptions.action`.
- Considerar válidas somente as ações `padrao` e `livre` quando a instância
  `modifierId` é `reacao`.
- Respeitar `appliesTo` da instância e do catálogo; uma Reaction geral é
  avaliada contra cada efeito selecionado.
- Integrar a violação ao relatório de `validateCharacterBuild` como erro,
  preservando a edição e evitando exceção durante o cálculo de preço.

## Fora de escopo

Remoção automática do modificador, bloqueio imediato no picker, descoberta de
gatilhos, prioridade, interrupção, janela, expiração, autorização,
persistência, replay e UI específica de Reaction.

## Critérios de aceite

- Movimento, reação e nenhuma geram violação com caminho do modificador.
- Padrão e livre são aceitas.
- Overrides de ação e escopo por efeito são respeitados.
- O relatório de ficha expõe `power.reaction-action-invalid` com severidade
  `error` sem lançar exceção.
- Fichas sem Reaction mantêm a ordem e o conteúdo dos diagnósticos existentes.
