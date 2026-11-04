# Especificação: editor de gatilho de Reaction

## Contexto

O domínio já carregava `reactionTrigger` e recusava uma execução de Reaction
sem gatilho compatível, mas o construtor não permitia configurar esse dado. A
interface, portanto, podia produzir uma ficha incompleta sem explicar como
corrigi-la.

Fonte primária: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). Reaction muda a ação padrão ou livre para uma reação automática quando uma circunstância específica ocorre.

## Decisão

- Exibir o editor somente quando a ação efetiva do efeito for `reacao`.
- Oferecer os eventos conhecidos pelo catálogo do encontro: ser atacado, ser
  tocado e sofrer dano.
- Permitir um identificador e uma descrição para eventos personalizados, sem
  fechar o contrato em um catálogo finito.
- Preservar a descrição existente ao trocar o tipo conhecido; preencher a
  descrição do catálogo somente quando ela ainda estiver vazia.
- Manter o shape serializável `{ kind, description }`, compatível com fichas
  legadas e com `getPowerEffectProfile`.
- Não inferir prioridade, janela, interrupção, alcance do evento ou despacho
  automático nesta fatia.

## Critérios de aceite

- Um efeito com ação efetiva `reacao` mostra a configuração de gatilho.
- O catálogo mostra os três eventos conhecidos e uma opção personalizada.
- Um gatilho personalizado existente continua editável sem ser convertido.
- A configuração não aparece em ações não-Reaction.
- Testes cobrem renderização do catálogo e preservação de dados legados.

## Fora de escopo

Validação de salvamento, descoberta automática de ocorrências, prioridade,
interrupção, expiração, autorização, persistência remota, replay e conversão
automática do extra Reaction em ação efetiva.
