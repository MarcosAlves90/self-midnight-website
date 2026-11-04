# Especificação: recuperação do terceiro grau de Aflição

## Problema

O motor já impede uma nova rolagem de recuperação para o terceiro grau, mas
não oferece a recuperação exigida pela regra. A condição fica sem uma saída
operacional por tempo ou ajuda externa.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, *Mutants & Masterminds Deluxe Hero's
  Handbook*, Cap. 6, p. 149: o alvo faz testes no fim de cada turno para
  remover primeiro e segundo graus; o terceiro exige um minuto de recuperação
  ou ajuda externa, como Treatment ou Healing, contra CD `10 + rank`.
- Esta fatia implementa somente o tempo decorrido e Treatment. Healing exige
  um contrato próprio para não confundir Cura com uma remoção genérica.

## Contrato

- `executeAfflictionThirdDegreeRecovery` recebe o poder/efeito e o alvo, e
  exige uma condição relacionada ao efeito em terceiro grau.
- `recovery: { kind: "time"; minutes: number }` remove a Aflição quando pelo
  menos um minuto foi explicitamente informado; abaixo disso retorna no-op.
- `recovery: { kind: "treatment"; actorId; skills; attributes; modifiers? }`
  executa Treatment contra CD `10 + rank`, exige ajuda de outro participante e
  remove todas as condições do mesmo efeito apenas em sucesso.
- A operação é pura, retorna resolução quando houve teste, preserva entradas e
  publica eventos de remoção em ordem estável.

## Compatibilidade e limites

- A recuperação normal de primeiro/segundo grau e a manutenção Progressiva
  continuam separadas.
- O contrato não inventa relógio global: o chamador fornece minutos decorridos.
- Healing, Cura, agendamento automático, persistência, histórico, UI e efeitos
  de múltiplas origens ficam fora desta fatia.

## Critério de aceite

Terceiro grau pode terminar por um minuto explícito ou por Treatment bem
sucedido contra a CD correta; tempo insuficiente e Treatment falho preservam o
estado; primeiro/segundo grau, auto-Tratamento e referências inválidas falham
antes da rolagem.
