# Revisão de uso e responsividade do MidNight

## Encontros: primeira entrega

O encontro mostra quem está jogando, quais ações estão disponíveis e onde os personagens estão. Criar um encontro, jogar e gerenciar mapas são tarefas distintas: não precisam disputar a mesma área da tela.

- Um cabeçalho compartilhado organiza título, estado e ação secundária.
- Os controles de turno têm nomes visíveis. Iniciativa e ações abrem sob a barra, sem cobrir o mapa. Interposição pendente continua visível.
- A lista de mapas e os ajustes de sessão ficam em um painel dedicado. As opções menos frequentes não são exibidas inicialmente.
- A criação usa caixas de seleção para as fichas. O campo de veículo só é relevante quando há um veículo disponível.
- A grade e as regras de combate não foram substituídas.

### Reprodução local

1. Inicie o aplicativo com `NEXT_PUBLIC_LOCAL_MODE=true`.
2. Crie duas fichas pela Galeria e abra **Personagem → Encontro**.
3. Marque a conta e as duas fichas. Desmarque e remarque uma delas, depois publique. Se houver uma decisão de iniciativa, conclua-a antes de começar.
4. Abra **Iniciativa** e **Ações**. Passe o turno e confira que o nome de quem joga mudou.
5. Em **Ferramentas do mapa**, selecione dois personagens e salve duas posições distintas. Aumente o zoom e recoloque o mapa no centro.
6. Abra **Mapas e sessão**. Feche com Esc e confira o foco. Duplique o mapa, volte ao original e confira **Novo mapa → Voltar ao mapa**.
7. Repita em 320, 390, 768 e 1440 CSS px. Procure rolagem horizontal, texto cortado, controles inacessíveis e informações que sumam ao mudar a largura.

### Revisão adversarial e margens

- A grade desenhada não tem controles sem ação. Para mover o mapa, arraste o fundo ou foque a área do mapa e use as setas; **Home** centraliza. A roda comum continua rolando a página.
- Fechar **Novo mapa**, trocar de mapa ou duplicá-lo devolve o foco ao botão **Mapas e sessão**. Só o mestre responsável vê **Duplicar mapa**, e falhas aparecem no próprio painel sem apagar o nome digitado.
- O mapa ativo usa a largura toda da área de conteúdo: não reserva uma segunda coluna quando a preparação não está aberta. A margem do conteúdo é a mesma da Galeria e da Loja, 16 CSS px de cada lado dentro da área útil. No desktop a barra de rolagem nativa fica fora dessa medida.

## Inventário inicial das demais telas

A inspeção local em desktop e celular incluiu Início, Login, Cadastro, Privacidade, Campanhas e veículos, Dashboard, Conta, Galeria, Loja, Personagem, Anotações, Individual, Inventário, Skills e Status. **Novo personagem** redireciona para a Galeria. As rotas Individual, Inventário e Status também foram abertas com fichas locais; as rotas sem ficha estão registradas separadamente como estados vazios. O modo local não valida permissões do Firebase, compras, contas reais ou sincronização entre usuários.

| Jornada | O que revisar nos próximos PRs |
| --- | --- |
| Dashboard e navegação | Dar prioridade às tarefas reais, como criar ou abrir uma ficha. Preservar o tema sem usar avisos decorativos como se fossem estados do sistema. Padronizar rótulos e cabeçalhos. |
| Galeria, criação e fichas | Usar os nomes do produto em vez de códigos e identificadores internos. Padronizar estados vazios e organização de ações. Revisar Individual, Atributos/Status, Inventário, Skills e Anotações com fichas preenchidas. |
| Campanhas e Loja | Deixar ação principal, disponibilidade e permissões evidentes. Explicar empréstimo/custódia quando o usuário estiver fazendo a ação, não no topo da lista. Testar listas preenchidas e diálogos. |
| Entrada, conta e privacidade | Unificar hierarquia, nomes acessíveis e mensagens de espera/erro. Conferir teclado, formulários e comportamento autenticado em ambiente de QA. |

Para cada mudança visual, anexar capturas reais em desktop e celular. Não tratar um HTTP 200 ou ausência de rolagem horizontal como prova de que a jornada funciona.
