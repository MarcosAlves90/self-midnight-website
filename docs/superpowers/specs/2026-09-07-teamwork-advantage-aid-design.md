# Especificação: Teamwork na ação Aid

## Fonte primária

- PDF inglês, Cap. 5, p. 140: a vantagem Teamwork concede +5
  circunstancial ao check de apoio de um Team Check, da ação Aid e de Team
  Attacks.
- PDF inglês, Cap. 8, p. 246: Aid é uma ação padrão; quem está em posição de
  atacar um oponente pode fazer um ataque contra CD 10 para ajudar um aliado
  engajado em combate corpo a corpo com esse oponente. Em sucesso, o ataque
  não afeta o oponente e o aliado recebe +2 circunstancial no próximo ataque
  contra esse oponente.

## Objetivo

Fechar o caller de Aid citado pela vantagem Teamwork, preservando a separação
entre a resolução do check de apoio, o consumo da ação e o modificador
temporário que será consumido pelo próximo ataque do aliado contra o oponente
indicado.

## Evidência atual

- src/modules/combat-resolution resolve ataques contra defesa, mas não possui
  uma resolução de ataque contra CD 10 que represente Aid.
- src/modules/combat-actions consome ações de encontro para ataques, mas não
  possui um executor de Aid nem publica bônus temporário para outro
  participante.
- SessionState já suporta modificadores temporários com escopo por tipo de
  check, descritores e consumo no próximo check aplicável.
- O ataque direto ainda não consome modificadores temporários; portanto o
  executor de Aid precisa ser acompanhado de uma integração mínima em
  executeAttack.

## Contrato

resolveAid(request, rollD20?):

- recebe supporterId, allyId, targetId, modifiers, checkTrait opcional e
  advantages opcional;
- faz um check de ataque contra CD 10, sem atingir nem alterar o oponente;
- adiciona { label: "Trabalho em equipe", value: 5 } apenas quando o
  apoiador possui a vantagem canônica trabalho_em_equipe com graduação
  positiva;
- retorna bonus: 2 em sucesso e bonus: 0 em falha.

executeAid(encounter, session, request, rollD20?):

- exige os participantes do apoiador e do aliado no SessionState;
- exige actionType: "standard" e consome uma ação padrão do apoiador;
- resolve o check sem aplicar o bônus ao oponente e sem criar consequência de
  ataque;
- em sucesso, grava no aliado um modificador temporário +2 para checks de
  ataque, limitado pelo descritor targetId e consumido no próximo ataque;
- em falha, consome a ação, mas não grava bônus;
- preserva os modificadores temporários do apoiador usados no próprio check,
  consumindo os marcados para o próximo check aplicável;
- devolve session e os eventos de sessão produzidos.

executeAttack:

- quando recebe session, coleta os modificadores temporários de fonte aid do
  atacante para um check de ataque cujo descritor é o targetId;
- incorpora esses modificadores antes de resolver o ataque e devolve a sessão
  após o consumo;
- um bônus de Aid para outro alvo não é aplicado nem consumido; um bônus
  aplicável é consumido mesmo quando o ataque falha, pois o check ocorreu.

## Invariantes

1. Aid sempre usa CD 10 e ação padrão.
2. A vantagem Teamwork altera somente o check do apoiador e uma única vez.
3. Aid com falha nunca aplica +2.
4. Aid com sucesso não resolve dano, condição, resistência ou acerto no
   oponente.
5. O +2 só se aplica ao aliado e ao targetId registrados.
6. O modificador de Aid é consumido no primeiro ataque aplicável.
7. Dados de fichas sem advantages, vantagens desconhecidas ou graduação zero
   mantêm o check anterior.

## Fora de escopo

- Team Attacks.
- Verificação geométrica de posição, alcance ou engajamento; o caller deve
  fornecer uma situação válida de Aid.
- UI, persistência, journal e fichas completas de exemplo.
- Alteração de dano, defesa ou efeitos do alvo.

## Critérios de aceite

- testes de resolução cobrem sucesso, falha, vantagem presente, ausência,
  graduação zero e CD fixa 10;
- testes do executor cobrem ação padrão, aplicação seletiva do +2, falha sem
  bônus, IDs estáveis e erro sem mutação para participantes ausentes;
- teste de ataque prova o consumo do +2 no alvo correto e sua não aplicação em
  outro alvo;
- typecheck, suíte, lint, build, Prettier e git diff --check passam;
- Obsidian registra fonte, contrato, invariantes, testes, limites e commit.
