# Especificação: Encontro mínimo jogável

## Objetivo

Expor o primeiro fluxo de sessão de combate na plataforma: um administrador configura e publica um encontro, enquanto os usuários participantes o recebem em tempo real e conduzem o próprio turno por ações ou Delay. A tela deve usar `EncounterState` como fonte de verdade e permanecer independente do documento persistido da ficha.

## Fonte primária e regra aplicada

Fonte primária: _Mutants & Masterminds Deluxe Hero’s Handbook_ (PDF em inglês fornecido pelo usuário).

- Cap. 3, p. 111: a iniciativa é um teste de `d20 + modificador de iniciativa`, com modificador formado por Agility, Improved Initiative e modificadores de poder; a ordem é do maior para o menor resultado.
- Cap. 6, p. 235–236: em cada rodada o personagem recebe uma ação padrão e uma de movimento (ou troca a padrão por outra de movimento), além de ações livres razoáveis e reações quando acionadas.
- Cap. 7, p. 247: Delay consome o turno inteiro; só pode ser escolhido antes de agir, passa o turno para depois de outro personagem e conserva a posição de iniciativa se o personagem não agir antes da próxima rodada.

Nesta primeira UI, o valor de iniciativa é inserido pelo usuário. A ficha ainda não possui um campo persistido de rolagem/resultado de iniciativa; portanto a tela não inventa um bônus nem grava esse valor em `CharacterDocument`.

## Fluxo de usuário — administrador

1. Acessar `Dashboard > Personagem > Encontro` como administrador.
2. Selecionar usuários participantes na lista de contas disponíveis e informar a iniciativa de cada um.
3. Publicar o encontro. A API valida o claim de administrador e cria o estado inicial no repositório compartilhado.
4. Visualizar rodada, ordem, participante ativo e saldo de ações em tempo real.
5. Encerrar ou acompanhar o encontro sem precisar editar fichas.

## Fluxo de usuário — participante

1. Acessar a mesma rota com uma conta incluída pelo administrador.
2. Receber a lista de encontros publicados por assinatura realtime.
3. Visualizar a ordem e o turno atual.
4. No próprio turno, gastar ação padrão, movimento ou livre; usar Delay antes de gastar uma ação; e avançar o turno.
5. Usuários não participantes não recebem nem podem alterar o encontro.

## Contrato de domínio

- `createEncounterState` cria um estado vazio.
- `applyEncounterEvent` é usado para `add-participant`, `set-initiative`, `start-encounter`, `spend-action`, `delay-turn` e `advance-turn`.
- A UI não mantém contadores de ação paralelos: exibe `actionsByParticipant` e `activeParticipantId` do motor.
- O documento compartilhado contém `adminId`, `participantUserIds`, título, versão, status e `EncounterState` serializado.
- A leitura realtime é filtrada por administrador ou `participantUserIds`.
- A criação e a aplicação de eventos passam por API autenticada; a API aplica o evento com transação e o Firestore não aceita escrita direta de participantes.
- O encontro não altera nem persiste `CharacterDocument` nesta fatia. O participante é identificado pelo usuário; a ligação com poderes/defesas da ficha fica para a fatia de efeitos.

## Estados da tela

- carregando: skeleton curto da configuração;
- autenticação carregando: skeleton curto;
- usuário não administrador sem convite: estado vazio;
- administrador: participantes disponíveis, inputs de iniciativa e validação;
- participante convidado: encontro publicado e atualização realtime;
- encontro ativo: ordem e controles de turno;
- erro de domínio: mensagem legível sem esconder a configuração atual.

## Fora de escopo

- execução de ataques, danos, resistência, Team Attack ou efeitos;
- rolagem automática da iniciativa;
- convite por link/e-mail e seleção de personagens de outros usuários;
- execução de efeitos sobre `CharacterDocument`;
- uso de Construct como requisito de produto. Fichas de exemplo podem ser usadas apenas para teste manual.

## Critérios de aceite

- A rota é acessível pela sidebar em desktop e mobile.
- Somente administradores veem e executam a configuração/criação.
- A API rejeita criação sem claim `admin` e eventos de usuários que não sejam administrador ou participante.
- Participantes convidados recebem o encontro por listener realtime; usuários externos recebem estado vazio.
- O modo local oferece um repositório compartilhado em memória/storage para testar o fluxo sem Firebase.
- Não é possível publicar sem participantes válidos ou com iniciativa inválida.
- Ao publicar, a ordem exibida é a ordenada pelo motor; o primeiro é o ativo.
- Gastar ação altera apenas o orçamento devolvido pelo motor e bloqueia o botão sem saldo.
- Delay só é habilitado antes de qualquer ação do turno e atualiza o participante ativo via motor.
- Avançar turno atualiza rodada/ativo pelo evento de domínio.
- A tela não grava alterações nas fichas.
- Testes cobrem o mapeamento de fichas, a apresentação dos estados e o fluxo de eventos principal.
