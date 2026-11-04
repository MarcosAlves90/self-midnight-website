# Design — Cura à Distância

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** ataque de toque + Cura unitária

## Contexto

O livro de Mutantes & Malfeitores 3ª edição define que Cura à Distância exige
um teste de ataque para tocar o alvo com o efeito. O perfil de efeito já
representa alcance, e o motor já possui um resolvedor de ataque, mas Cura ainda
não tem uma operação que componha os dois passos sem consumir duas ações.

## Decisão

Adicionar `executePowerCureAtDistance`. O request exige que o perfil efetivo de
Cura tenha alcance `distancia` e recebe um contrato explícito de toque:

- `attack`, com defesa do alvo e modificadores para o teste; ou
- `automatic`, para a decisão da cena de alvo cooperativo e imóvel.

No modo `attack`, o domínio resolve o ataque sem aplicar uma ação intermediária.
Se acertar, delega à Cura unitária, que consome uma única ação e registra o uso.
Se errar, consome a ação e registra a utilização de Cura, mas não faz o teste de
Cura nem altera a sessão. O modo `automatic` pula somente o toque e mantém a
rolagem normal de Cura.

## Invariantes

- Perfil que não seja `cura` ou não tenha alcance `distancia` falha antes da
  rolagem.
- Uma chamada consome no máximo uma ação de encontro.
- Um ataque de toque falho não faz uma segunda rolagem nem altera a sessão.
- O limite de uma Cura por turno continua aplicado nos acertos e erros.
- O contrato de toque automático é opt-in; o motor não deduz cooperação,
  imobilidade, defesa ou linha de efeito.
- Entradas permanecem imutáveis.

## Fora de escopo

- Percepção para eliminar o ataque de toque.
- Área, Seletivo, Ressurreição, Estabilizar, Empático e Persistente combinados
  com alcance à distância.
- Distância numérica, linha de efeito, cobertura, alvo indefeso e autorização
  da cena.
- Histórico, persistência, sincronização, replay e UI.
