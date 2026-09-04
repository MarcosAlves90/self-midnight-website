# Especificação: restrição do benefício Action de Esforço Extra

## Problema

executeExtraEffortAction usa SessionState, mas concede uma ação adicional sem
consultar as restrições de Tonto e Atordoado.

## Contrato

- Atordoado não pode usar o benefício Action porque não pode realizar ações,
  inclusive livres.
- Tonto não pode receber o benefício Action porque ele concede uma ação padrão
  adicional, enquanto Tonto está limitado a uma única ação padrão por turno.
- A rejeição ocorre antes de use-extra-effort e grant-action.
- Nenhum dos dois agregados sofre mutação em caso de rejeição.
- Participantes sem essas condições mantêm o comportamento atual.

## Evidência normativa e inferência

O PDF primário em inglês afirma que Esforço Extra é uma ação livre e que o
benefício Action concede uma ação padrão adicional. Também afirma que Dazed é
limitado a uma única ação padrão e que Stunned não pode realizar ações,
inclusive livres. O bloqueio de Tonto para este benefício é uma inferência
direta da combinação desses contratos, não uma frase isolada do livro.

## Fora de escopo

Benefícios de bônus, poder, perícia, velocidade, força, salvamento, reroll e
power stunt não são alterados nesta fatia.
