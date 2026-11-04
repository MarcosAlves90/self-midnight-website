# Power Nullify Effortless Design

**Data:** 2026-09-04  
**Fonte normativa:** Mutants & Masterminds Deluxe Hero's Handbook, PDF
primário em inglês, Cap. 6, p. 173.

## Regra coberta

O extra `Effortless` de Nulificar permite tentar novamente após dois ou mais
graus de falha sem exigir Esforço Extra e permite repetir a tentativa um
número ilimitado de vezes. O custo indicado no livro é +1 por graduação.

Essa exceção remove apenas o custo de Esforço Extra do retry. Cada uso ainda
é uma ação padrão normal de Nulificar; o extra não concede uma ação adicional,
não elimina o ataque nem altera a oposição.

## Contrato

`executePowerNullifyRetry` continua exigindo a falha anterior elegível, a mesma
cena/sujeito, o turno ativo e uma ação padrão disponível. Quando a nova
solicitação contém o modifier de catálogo `sem-esforco` aplicado ao efeito
`nulificar`, a operação:

1. não emite `use-extra-effort`;
2. não aumenta `pendingFatigue` nem marca `usedTurnKey`;
3. delega a mesma resolução normal de Nulificar;
4. retorna `authorization: null` para tornar a exceção explícita.

Sem o extra, o contrato anterior permanece inalterado: o benefício
`nullify-retry` é validado e aplicado uma vez por turno.

## Limites

O domínio não interpreta `Effortless` em Mind Reading nem implementa outros
extras de Nulificar nesta fatia. O número ilimitado é limitado por recursos
normais de cada turno, especialmente a ação padrão. Área, Broad, Simultaneous,
Concentration, contra-ataque, ponto heroico, persistência, replay e UI ficam
fora do escopo.

## TDD

Casos obrigatórios:

- o catálogo existente expõe `sem-esforco` para Nulificar com custo +1 por
  rank, compartilhando o modifier com Leitura Mental;
- retry com o extra não exige participante registrado na sessão para Esforço
  Extra nem altera o ledger de fadiga;
- retry sem o extra continua consumindo `nullify-retry`;
- mesmo com `Effortless`, ausência de ação padrão rejeita antes da rolagem;
- o resultado do retry continua sendo o executor normal de Nulificar.
