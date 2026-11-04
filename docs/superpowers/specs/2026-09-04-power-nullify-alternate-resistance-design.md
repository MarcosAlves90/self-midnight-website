# Power Nullify Alternate Resistance Design

**Data:** 2026-09-04  
**Fonte normativa:** Mutants & Masterminds Deluxe Hero's Handbook, PDF
primário em inglês, Cap. 6, p. 173.

## Regra coberta

O extra `Alternate Resistance` permite que Nulificar use Fortitude em vez de
Will para representar um efeito resistido por saúde e vigor, com custo indicado
como +0 por graduação. A regra base continua usando a maior entre a graduação
do efeito e a defesa de Will quando o alvo é o usuário do efeito; contra o
sujeito, usa a graduação do efeito.

## Contrato

`effectOptions.nulificar.nulificarResistencia` aceita `vontade` (padrão) ou
`fortitude`:

- `fortitude` exige `resistencia-alternativa` aplicado a `nulificar`;
- alvo usuário com resistência Will exige `targetWill`;
- alvo usuário com resistência Fortitude exige `targetFortitude`;
- a resistência do sujeito continua somente `effectRank`;
- opção inválida, modifier ausente ou valor ausente/infinito falha antes da
  rolagem;
- o resultado expõe o tipo efetivo de resistência para auditoria do caller.

O adapter continua responsável por fornecer a defesa do alvo. O domínio não
calcula Fortitude a partir de uma ficha incompleta nem modifica estado.

## Limites

Não alterar a fórmula de ataque, a regra de Broad/Simultaneous, a UI, o custo
automático ou outros efeitos além de Nulificar nesta fatia.

## TDD

Casos obrigatórios:

- padrão Will mantém a resistência atual;
- Fortitude exige o modifier e usa `max(effectRank, targetFortitude)`;
- sujeito ignora a defesa alternativa e usa a graduação do efeito;
- modifier ausente, opção inválida e valor ausente falham antes do roller;
- miss, resultado e imutabilidade permanecem protegidos.
