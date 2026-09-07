# Team Attacks e Teamwork — especificação

## Objetivo

Fechar a regra central de Team Attack no boundary de resolução de combate,
preservando cada ataque individual e calculando o bônus coletivo que o efeito
atinge. A fatia não aplica resistência, consequência, dano ou consumo de ações;
essas composições dependem do efeito específico e da sincronização de iniciativa
do encontro.

## Fonte normativa

- Livro inglês fornecido: Cap. 5, p. 140: Teamwork concede +5 circunstancial
  quando o personagem apoia Team Checks, Aid ou Team Attacks.
- Livro inglês fornecido: Cap. 8, p. 251: Team Attack exige mesmo efeito e
  resistência, diferença máxima de cinco ranks, ataques contra a defesa do alvo,
  maior rank entre os acertos e bônus de +2 ou +5 pelos graus dos demais
  acertos. Falhas não reduzem o resultado.
- Livro inglês fornecido: Cap. 8, p. 251: efeitos que não exigem ataque podem
  entrar no conjunto e contam como um grau quando não são o ataque principal.
- O mesmo trecho exige que os atacantes atrasem para o mesmo ponto da ordem de
  iniciativa. O estado atual do encontro não possui evento/ledger de Delay; essa
  precondição será modelada em fatia posterior, sem ser simulada aqui.

## Contrato

`TeamAttackRequest` recebe um alvo e pelo menos dois membros. Cada membro
declara:

- um `AttackRequest`, que fornece atacante, alvo, efeito, defesa e modificadores;
- `effectRank` e `resistanceId`, comparados entre todos os membros;
- `role`, exatamente um `main` e os demais `support`;
- `requiresAttackCheck`, default `true`;
- vantagens do membro, para que Teamwork seja aplicado apenas ao apoiador.

O resolvedor:

1. valida IDs, alvo, efeito, resistência, ranks e papéis antes de rolar;
2. adiciona +5 ao modificador dos membros `support` com a vantagem
   `trabalho_em_equipe` positiva;
3. resolve um ataque por membro que exige check;
4. trata membro sem check como acerto automático sem rolagem;
5. ignora falhas para a agregação;
6. escolhe entre os acertos o maior rank como rank efetivo, com ordem de entrada
   como desempate;
7. soma os graus dos demais acertos; um grau gera +2 e três ou mais geram +5;
8. retorna os resultados individuais, o rank efetivo, o bônus e os graus
   agregados, sem aplicar uma resistência.

## Invariantes e limites

- O resolvedor não muta requests nem estado externo.
- Nenhuma rolagem ocorre se a validação estrutural falhar.
- Falhas de ataque não consomem graus negativos.
- Teamwork não melhora o membro `main` nesta fatia: ele é um bônus de apoio.
- `resistanceId` é uma identidade canônica fornecida pelo adaptador do efeito;
  não se infere resistência a partir de texto livre ou do exemplo Construct.
- O uso de Construct, se aparecer nos testes, será somente fixture mínima para
  provar contratos; Construct continua sendo um exemplo do livro, não requisito
  de produto.

## Fora do escopo

- Delay e sincronização entre turnos/participantes.
- Consumo de standard actions de todos os atacantes.
- Resistência e consequência específicas de Damage, Affliction, Weaken etc.
- UI, persistência, journal e autorização.
