# Especificação: Healing como ajuda externa ao terceiro grau

## Problema

O motor já suporta a recuperação do terceiro grau por tempo e Treatment, mas
o efeito Cura/Healing ainda não consegue cumprir a alternativa citada na regra.
O executor genérico de Cura trata Dano, portanto não deve ser desviado para
remover Aflições silenciosamente.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 149: o terceiro grau de Aflição pode ser encerrado por
  ajuda externa, como Treatment ou Healing, contra CD `10 + rank`.
- Cap. 6, p. 162: Healing é um efeito de ação padrão, alcance Close e duração
  Instant; sua operação própria usa uma rolagem de Healing.
- A especificação restringe a operação a uma ação explícita de Cura/Healing e
  a um alvo Aflição fornecido pelo chamador; geometria de alcance continua
  sendo uma dependência do contexto de mesa.

## Contrato

- `executePowerCureAfflictionRecovery` recebe uma utilização de Cura e a
  referência explícita ao poder/efeito de Aflição em terceiro grau.
- A rolagem usa bônus igual ao rank efetivo da Cura e CD `10 + rank` do efeito
  de Aflição.
- O auxiliar e o alvo devem ser participantes distintos; a ação declarada é
  consumida pelo encontro exatamente uma vez.
- Sucesso remove todas as condições da mesma fonte da Aflição; falha mantém a
  sessão e ainda retorna a resolução/ação consumida, como Cura existente.

## Compatibilidade e limites

- `executePowerCure` continua removendo somente consequências de Dano/Fadiga e
  Ressurreição já suportada; não recebe um modo implícito de Aflição.
- Não há autoalcance, ataque de toque, Área, Percepção, Persistente, Cura
  Empática, relógio, histórico, persistência ou UI nesta fatia.

## Critério de aceite

Cura/Healing externo encerra terceiro grau com a CD correta e uma ação;
resultado falho preserva a condição; primeiro/segundo grau, poder não-Cura,
autoajuda e Aflição inexistente falham antes da rolagem.
