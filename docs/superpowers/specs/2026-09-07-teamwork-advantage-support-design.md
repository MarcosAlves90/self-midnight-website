# Design: Vantagem Teamwork em Team Checks

## Fonte e contexto

O PDF inglês descreve a vantagem `Teamwork` como um bônus circunstancial de +5
no check de quem apoia um Team Check; a mesma vantagem também cobre Aid e Team
Attacks (Cap. 5, p. 140). A regra-base de Team Checks define que o líder faz
seu check normalmente e cada ajudante faz o check contra CD 10, somando os
graus dos ajudantes para determinar o auxílio ao líder (Cap. 1, p. 16).

O resolver atual já calcula checks individuais e agrega graus, mas o contrato
de `CharacterSkillParticipantRequest` não transporta vantagens da ficha. A
vantagem existe no catálogo como `trabalho_em_equipe`, porém não chega ao
resolver.

## Escopo

- transportar instâncias de vantagem opcionais no participante de Skill/Teamwork;
- reconhecer o ID canônico `trabalho_em_equipe`;
- aplicar `+5` somente ao check de cada ajudante que possua a vantagem;
- deixar o check do líder normal, mesmo que o líder possua a vantagem;
- preservar a agregação existente com base no grau efetivamente resolvido;
- manter a ausência de vantagem, IDs desconhecidos e dados legados sem mudança.

Aid e Team Attacks ficam fora desta fatia porque exigem callers próprios. UI,
persistência e fichas completas de exemplo também ficam fora.

## Invariantes

1. O bônus da vantagem não é aplicado ao líder por ele apenas liderar o Team
   Check.
2. Cada ajudante é avaliado independentemente; dois ajudantes com a vantagem
   recebem dois bônus em seus próprios checks.
3. O +5 altera o resultado do check do ajudante e, por consequência, pode
   alterar a banda agregada do auxílio; não é somado diretamente ao líder.
4. Absent Ability continua sendo pré-validada antes de qualquer d20.
5. A request de entrada permanece imutável e o caminho sem a vantagem mantém
   os mesmos resultados.

## Critérios de aceite

- ajudante com `trabalho_em_equipe` recebe um modificador `+5` no check contra
  CD 10;
- ajudante sem a vantagem não recebe o modificador;
- líder com a vantagem não recebe o modificador no check de liderança;
- vantagem desconhecida ou instância com graduação zero não ativa o bônus;
- a agregação usa o novo grau do ajudante, sem bônus direto adicional no líder;
- Teamwork de Esforço Extra continua preservando o bônus do Esforço Extra e o
  `+5` da vantagem no participante correto.
