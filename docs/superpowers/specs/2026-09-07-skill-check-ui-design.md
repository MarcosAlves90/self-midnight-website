# Especificação: Teste de Perícia na Plataforma

## Objetivo

Disponibilizar um fluxo real de teste de perícia na tela existente de Perícias.
O usuário escolhe uma perícia, informa a Classe de Dificuldade e recebe o
resultado produzido pelo motor, sem a UI recalcular bônus, margem ou graus.

## Usuário e fluxo

1. O usuário abre `Dashboard > Personagem > Perícias`.
2. O usuário aciona o ícone de dado da perícia desejada.
3. O sistema abre um diálogo com o nome da perícia, o bônus projetado pela
   ficha e uma CD inicial de 15 editável.
4. O usuário confirma `Rolar perícia`.
5. O sistema executa `resolveCharacterSkillCheckOutcome` com os atributos e
   valores atuais da ficha, mostra o d20, modificadores, total, margem, grau,
   resultado e explicação, e mantém o diálogo aberto para leitura.
6. Uma CD inválida impede a operação e informa como corrigir.

## Contrato de domínio

- A UI monta somente `CharacterSkillCheckRequest`.
- `resolveCharacterSkillCheckOutcome` continua sendo a única fonte de verdade
  para bônus, pré-condições, rolagem, margem, grau e sucesso/falha.
- A rolagem usa o utilitário de d20 já existente, sem notificação duplicada.
- O fluxo não persiste resultado: um teste de perícia é uma ocorrência de cena,
  não uma alteração da ficha.

## Estados de interface

- Fechado: apenas o ícone de dado permanece na linha.
- Aberto/sem resultado: formulário de CD e resumo do bônus projetado.
- Resultado de sucesso: destaque positivo e detalhes completos da resolução.
- Resultado de falha: destaque de falha e os mesmos detalhes explicáveis.
- Erro de validação: mensagem próxima ao formulário, sem rolar.
- Vazio: a tela existente continua exibindo a mensagem quando a busca não
  encontra perícias.
- Responsivo: o diálogo deve caber em viewport móvel e manter controles
  acessíveis por teclado.

## Fora de escopo

- Teamwork, opposed checks, pontos heroicos, ações de encontro e persistência
  remota.
- Alterar valores da ficha, gravar histórico ou criar nova regra de CD.
- Usar Construct ou qualquer ficha de exemplo como requisito.
