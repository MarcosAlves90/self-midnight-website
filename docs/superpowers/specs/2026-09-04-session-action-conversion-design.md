# Especificação: conversão de ação com contexto de sessão

## Problema

O agregado de encontro já converte uma ação padrão em movimento, mas a
operação pura não conhece condições de sessão. Sem uma fachada contextual,
um participante Atordoado pode receber uma conversão fora do contrato de
ações.

## Contrato

- encounter-session-state expõe uma operação para converter standard em move.
- A operação aceita SessionState e retorna encounter, session e o evento
  aplicado.
- Tonto pode usar sua ação padrão como movimento, conforme o livro.
- Atordoado não pode converter ação; a rejeição acontece antes da mutação.
- A sessão não é alterada pela conversão.
- O agregado encounter-state continua puro e mantém sua API existente.

## Evidência normativa

O PDF primário em inglês de Mutants & Masterminds, Cap. 1, p. 17, afirma que
Dazed pode usar sua ação padrão para realizar um movimento, como de costume.
Na p. 18, Stunned não pode realizar nenhuma ação.

## Fora de escopo

Concessão de ações por Esforço Extra, reações e componentes de UI ficam para
fatias separadas.
