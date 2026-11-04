# Design: Recuperação Instantânea em Aflição

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte primária

O [PDF primário em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 150, define `Instant Recovery`: o alvo se recupera automaticamente, sem teste, no fim da rodada em que a duração do efeito termina. O exemplo do livro explicita que uma Aflição com duração instantânea dura uma rodada; uma duração sustentada depende de o efeito deixar de ser sustentado.

## Problema

O catálogo já oferecia `recuperacao-instantanea`, mas o executor aplicava as condições da Aflição sem copiar a duração do efeito para o estado da sessão. Assim, o motor não removia automaticamente uma Aflição instantânea ao final da rodada.

## Decisão

- Quando o modificador alcança `aflicao` e a duração efetiva do efeito é `instantaneo`, cada condição aplicada recebe `{ kind: "rounds", remaining: 1 }`.
- A duração efetiva vem de `getPowerEffectProfile`, portanto um override de `effectOptions` é respeitado.
- O executor não inventa uma duração para `concentracao`, `sustentado`, `continuo` ou `permanente`; esses casos dependem de um futuro estado explícito de manutenção/encerramento do efeito.
- A mesma duração é aplicada à condição principal e às condições de `Condição Extra`.

## Invariantes

1. Sem `recuperacao-instantanea`, condições de Aflição preservam o comportamento e a ausência de duração anteriores.
2. Uma Aflição instantânea com o modificador expira no avanço de rodada, sem exigir `recoverSessionState` ou uma nova rolagem.
3. O modificador só afeta a Aflição quando seu `appliesTo` inclui `aflicao`.
4. O estado e o poder de entrada permanecem imutáveis.
5. Durações não instantâneas não recebem um prazo artificial enquanto o motor não representar a manutenção do efeito.

## Não objetivos

- Modelar ativação, manutenção, interrupção ou encerramento de efeitos sustentados/concentrados.
- Alterar custo ou validação do modificador.
- Implementar `Enfraquecer`, `Reversível` ou recuperação por teste.
