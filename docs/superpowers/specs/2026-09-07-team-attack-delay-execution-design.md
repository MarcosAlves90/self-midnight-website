# Delay e execução de Team Attack — especificação

## Objetivo

Transformar o resolvedor de Team Attack em uma ação executável no encontro,
registrando o Delay dos membros e consumindo uma ação padrão de todos de forma
atômica no ponto do atacante mais lento.

## Fonte normativa

- Livro inglês fornecido: Cap. 8, p. 247: Delay é uma ação sem custo; o
  personagem precisa atrasar o turno inteiro sem ter tomado ação, pode agir
  depois que outro personagem agiu e, se a iniciativa voltar na rodada seguinte
  sem que ele aja, perde o turno atrasado.
- Livro inglês fornecido: Cap. 8, p. 251: em Team Attack todos os atacantes
  devem atrasar até o mesmo ponto da ordem de iniciativa, o ponto do atacante
  mais lento; cada um então faz seu ataque.

## Contrato de estado

`EncounterState.delayedTurnsByParticipant` guarda, por participante, a rodada e
a posição da iniciativa no momento em que ele atrasou. O evento `delay-turn`:

- só aceita o participante ativo;
- exige standard e move ainda disponíveis, porque o turno inteiro é atrasado;
- não consome ação;
- avança para o próximo participante e preserva o orçamento do atrasado.

Quando o ciclo alcança a próxima rodada sem o participante entrar em um Team
Attack, o marcador é removido e o orçamento normal da nova rodada é criado; isso
representa a perda do turno atrasado descrita no livro.

## Contrato de execução

`spend-team-attack` é um evento atômico interno do encontro. Ele exige:

- pelo menos dois IDs distintos;
- todos presentes no encontro;
- o participante ativo sendo o mais lento entre os membros pela ordem vigente;
- cada membro não ativo possuindo um marcador de Delay da rodada corrente;
- uma ação standard disponível para cada membro.

O evento reduz uma ação standard de cada membro e remove os marcadores
consumidos. `executeTeamAttack` resolve os checks somente depois de validar a
coordenação e aplica o evento apenas quando as rolagens terminam com sucesso
técnico. O resultado coletivo continua sendo o produzido por
`resolveTeamAttack`; resistência e consequência ficam com adaptadores de efeito.

## Invariantes

- A validação de coordenação ocorre antes do primeiro d20.
- Falha de validação ou roller inválido não consome ações.
- O input e o encontro de entrada permanecem imutáveis.
- O evento é único e permite replay atômico; não há decremento parcial se um
  membro não puder participar.
- Ações de reação, movimento ou full não são aceitas como Team Attack nesta
  fatia; o livro define o ataque como ação padrão.

## Fora do escopo

- Resistências e consequências de Damage, Affliction, Weaken ou outros efeitos.
- Geometria, alcance, engajamento e autorização.
- Retomar manualmente um Delay isolado fora do caller Team Attack; o marcador
  foi modelado para a coordenação desta ação e seu turno perdido.
