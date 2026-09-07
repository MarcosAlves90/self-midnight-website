# Design: Teamwork de Esforço Extra e Absent Ability

## Contexto

O PDF inglês define Team Checks como um check normal do líder e um check de
cada ajudante contra CD 10; os graus de sucesso e falha dos ajudantes são
agregados para conceder o bônus ou penalidade ao líder (Cap. 1, p. 16). O
mesmo livro define Esforço Extra como uma ação livre limitada a uma vez por
turno, cujo benefício `Bonus` melhora um check (Cap. 1, p. 19). Uma habilidade
ausente falha automaticamente qualquer check que a requeira (Cap. 3, p. 109).

O resolver `resolveCharacterTeamworkCheckOutcome` já representa o preflight
contextual: ele enumera falhas do líder e dos ajudantes sem fabricar d20 ou
graus quando qualquer participante tem a habilidade ausente. O caller
`executeExtraEffortTeamwork` ainda ignora esse outcome, chama o resolver legado
e não entrega a sessão pós-Esforço Extra aos participantes.

## Escopo

Alterar somente o caller de Teamwork de Esforço Extra e seu contrato público:

- encaminhar `bonus.session` ao líder e a todos os ajudantes;
- manter o modificador do Esforço Extra somente no participante selecionado;
- usar o outcome contextual discriminado;
- preservar a agregação legada quando todos os participantes são elegíveis;
- retornar falhas automáticas sem d20 quando o líder, um ajudante ou vários
  participantes têm a habilidade requerida ausente;
- preservar consumo, imutabilidade e validações existentes.

Ficam fora desta fatia a vantagem `Teamwork` (+5), novos graus para falha
automática, UI, persistência, journal e fichas completas de exemplo.

## Invariantes

1. O evento e a fadiga do Esforço Extra continuam na sessão retornada quando o
   benefício foi declarado por um participante elegível a Esforço Extra.
2. A request de entrada e a sessão de entrada não são mutadas.
3. O bônus aparece somente no líder ou ajudante selecionado.
4. Qualquer falha automática impede todas as rolagens do Teamwork e não cria
   `CharacterTeamworkCheckResolution` nem grau sintético.
5. Sem falha automática, o líder, os ajudantes, o agregado de graus e a
   resolução existente continuam sendo produzidos pelo resolver legado.

## Critérios de aceite

- Caso nominal com líder selecionado: dois participantes recebem o mesmo
  snapshot de sessão pós-custo para preflight, mas só o líder recebe o bônus.
- Caso nominal com ajudante selecionado: só esse ajudante recebe o bônus.
- Líder com habilidade ausente: outcome automático, uma falha de papel
  `leader`, zero d20 e fadiga pendente.
- Ajudante com habilidade ausente: outcome automático com índice estável,
  zero d20 e fadiga pendente.
- Líder e ajudante ausentes: todas as falhas são reportadas em ordem e não há
  d20.
- A request e a sessão originais continuam intactas.

## Decisões e limites

O vencedor/agregado não será inventado para Absent Ability. A nota existente
`_Pesquisa - Character Teamwork Skill Absent Ability` já registra que a fonte
não define quantos graus uma falha sem resultado numérico representa; esta
fatia apenas transporta a falha para o caller correto. Construct e outros
personagens de exemplo serão usados somente como fixtures mínimas quando
necessário, nunca como fichas de catálogo.
