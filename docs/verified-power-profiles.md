# Catálogo verificável de poderes (#45)

Fontes canônicas: _Mutants & Masterminds Deluxe Hero’s Handbook_, cap. 6, pp. 143–207 impressas. As pp. 146–147 resumem perfis, pp. 149–187 descrevem os efeitos, pp. 188–204 detalham extras e falhas, e pp. 204–207 tratam dos descritores. A p. 208 já abre o cap. 7. Inventário da ficha auditado a partir de `697356f`; consumidores reavaliados sobre `aa2ecd8`. **Modelado** indica apenas ficha/catálogo; **não avaliado** não equivale a inexistente nem executável. `EFFECTS` (abaixo) tem 40 IDs de ficha; não é uma afirmação de correspondência 1:1 com as entradas do Handbook, que inclui exemplos/efeitos derivados como Blast, Dazzle e Alternate Form.

## Perfis com evidência verificável

| Combinação                                            | Custo no Handbook                                                                                            | Graduação, resistência, duração e alvo                                                                                                          | Estado e consumidor                                                                                                                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dano de perto simples                                 | 1 PP/graduação (p. 156)                                                                                      | Graduação do efeito; Resistência CD 15 + graduação antes de crítico; instantâneo; um alvo dentro de alcance                                     | Ataque dedicado em `execute-character-damage-attack`, perfil reproduzido na verificação e no teste de integração.                                                                                |
| Dano perto + Acurado, Alcance ou Penetrante           | +1 PP fixo por graduação do extra (pp. 188, 189, 195)                                                        | Mesma resistência/duração/alvo; Acurado +2 no ataque por graduação; Alcance estende por 5 pés; Penetrante não excede graduação do efeito        | Verificação de custo para instâncias de graduação 1 apenas; extras existentes no consumidor de Dano Direto. Outras representações não são certificadas.                                          |
| Dano à distância/Área, Split, Multiattack, Secundário | Custo depende do alcance e extras/falhas                                                                     | O DC, alcance e alvo variam pelo perfil; Área não é um ataque único e pode exigir Esquiva antes da resistência                                  | Existem consumidores específicos e testes; não certifica composição arbitrária nem inclui Área, Split, Multiattack ou Secundário no recorte estático. Dano à distância simples é verificado separadamente.                                                                                   |
| Aflição                                               | 1 PP/graduação básico (pp. 149–150)                                                                          | CD 10 + graduação; Fortitude ou Vontade; inicialmente instantâneo, recuperação dos efeitos condicionais separada; alvo próximo no perfil básico | Consumidores dedicados de imposição, área e recuperação. Alternativas de resistência, extras e falhas requerem confirmação por perfil.                                                           |
| Enfraquecer                                           | 1 PP/graduação (pp. 186–187)                                                                                 | CD 10 + graduação; Fortitude ou Vontade; instantâneo, com recuperação separada; alvo próximo no perfil básico                                   | Consumidores dedicados; não certifica traços não projetados no runtime.                                                                                                                          |
| Cura                                                  | 2 PP/graduação (p. 162)                                                                                      | Teste de efeito CD 10, não resistência do alvo; instantâneo; alvo próximo no perfil básico                                                      | Consumidores diretos e variantes selecionadas (p.ex. Estabilizar e Restaurativo). Não inferir outras combinações.                                                                                |
| Nulificar                                             | 1 PP/graduação (pp. 173–174)                                                                                 | Teste oposto; instantâneo; alcance à distância e descritor compatível                                                                           | Consumidores dedicados direto, área e simultâneo. Nos perfis de Proteção e movimento rastreados, a interrupção atinge todo o arranjo; Nulificar com Concentração mantém a supressão no teste direto.                                                                                     |
| Membros auditados de Arranjo estático            | Limite por membro = custo auditado do principal; +1 PP por alternativo estático fora do limite (pp. 188–190) | Cada membro mantém seus próprios parâmetros verificados. Permanente é incompatível; ser temático é julgamento do GM.                    | **Verificado no Encontro** para os perfis explicitados abaixo: só o efeito ativo é projetado e pode ser executado; custo e elegibilidade são revalidados pelo servidor.                                                     |
| Outros Arranjos estáticos                             | Regra admite mais efeitos desde que o total e outros limites sejam respeitados                               | Uma seleção ativa, troca livre uma vez por turno; supressão compartilhada (p. 190)                                                              | O arranjo fica bloqueado para uso até verificação do perfil. Custos compostos e variantes sem perfil de execução continuam sem certificação. |
| Arranjo dinâmico                                      | +1 PP no principal dinâmico, +2 PP por alternativo dinâmico; orçamento distribuível separado (p. 190)        | Membros podem operar simultaneamente com graduação efetiva alocada; distribuição livre uma vez por turno                                        | Não avaliado por este verificador estático. A alocação dinâmica tem contrato separado em DYNAMIC-ARRAY-CONTRACT.md e foi entregue no #205.                                                                                          |

Tudo que não está explicitamente demonstrado nas linhas selecionadas, incluindo falhas compostas, opções de duração estendida, preço parcial por graduação, reações ou forma alternativa, fica fora desta certificação. A capacidade de salvar uma ficha ou cotar um custo não confirma suporte pelo motor. Não há valores substitutos para perfis não avaliáveis.

## Arranjos estáticos: o que a ficha verifica (#175)

A regra de Alternate Effect (Handbook, pp. 189–190 impressas) admite mais de um efeito por membro quando o custo combinado cabe no orçamento do principal. O +1 PP de cada alternativo estático não aumenta esse orçamento. Efeitos permanentes não são elegíveis. A coerência do tema continua sob avaliação do mestre.

- O PR #227 já entregou a elegibilidade e a seleção **para prévia na ficha**. A verificação de Dano de perto não substitui a regra geral: perfis compostos, outras formas de Dano e modificadores sem preço conferido são **não avaliáveis**, não proibidos pelo livro. Estruturas inválidas e aninhadas não recebem certificação.
- O seletor da ficha continua sendo uma prévia independente. A troca no encontro não altera a ficha nem usa o saldo do arranjo dinâmico.
- O recorte verificado aceita Dano de perto com os extras fixos já auditados, Dano à distância simples (Distância Aumentada para toda a graduação comprada), Aflição de perto simples (incluindo a escolha prevista de resistência), Enfraquecer de perto simples com resistência de Fortitude e um traço reconhecido, e Cura de perto simples. Cada membro deve conter um único efeito. A presença no catálogo não certifica um perfil composto.

## Troca em combate

Em Encontros, abra **Arranjos de poderes** no painel da ação. Um arranjo
estático auditado começa no principal. Trocar é uma ação livre, uma vez
no turno do titular (Handbook p. 190); escolher novamente o efeito ativo
não gasta a troca. A seleção versionada não edita a ficha. Todas as
listas e execuções que usam a projeção de arranjos recebem só o membro
ativo. Cada membro mantém alcance, resistência e custo próprios, com
os executores normais do Encontro. Sem perfil certificado, a opção fica sem execução;
um ID desatualizado não ativa o principal por engano.

### Fontes compartilhadas (#259)
- **Verificado:** o modo exclusivo e o dinâmico não coexistem e compartilham a troca do turno (p. 190). A alocação usa somente entradas dinâmicas; zero remove a opção. Recarregar não repõe a alocação nem muda a seleção.
- **Verificado:** Device registrado no membro principal vincula todo o arranjo a uma única fonte. Perder o Device impede seu uso e interrompe Proteção/movimento rastreados. Recuperar devolve as opções já escolhidas, sem reativar esses efeitos. Não distribuímos componentes de uma fonte entre Devices independentes.
- **Verificado:** um Nulificar bem-sucedido encerra Proteção e movimento rastreados de todo o grupo. Instantâneo permite uma nova ativação normal; Concentração direta suprime o grupo enquanto for mantida (pp. 173–174, 190). Já resolver um ataque ou teste instantâneo não cria um botão de manutenção.
- **Verificado:** Countering usa o membro atualmente utilizável para iniciar novo contra-efeito/reação. Se a condição já aconteceu, seu registro histórico é a fonte da oposição (pp. 147–148), mesmo depois de sair do arranjo.
- **Parcial:** a integração automática cobre Proteção e movimento de combate rastreados no encontro, não todos os efeitos contínuos, custos compostos, reações ou variantes de área que permanecem no mapa.
- **Adjudicado pelo mestre:** coerência temática, efeitos novos fora dos perfis verificados e consequências narrativas. Não inferir adjudicação pelo nome.
- **Não suportado:** um membro Permanente ou um subarranjo aninhado. A automação de drenagem genérica por nome ou o desconto Removível na compra de um arranjo não são garantidos por este perfil; não use o vínculo operacional para alterar o preço.


## Perfis ofensivos compostos (#261)

| Perfil | Cobertura | Limite operacional |
| --- | --- | --- |
| Ligado · Dano, Aflição, Enfraquecer | **Verificado** (Deluxe pp. 149–150, 156–157, 186–187, 194) | Dois ou três efeitos instantâneos padrão, mesmo alcance comprado, um alvo de ficha real. Uma ação e um ataque; Fortitude compartilhada conserva o mesmo total, com a CD de cada efeito. Fonte indisponível e versão antiga são rejeitadas antes da rolagem. |
| Split, Multiattack, Efeito Secundário | **Verificado** nos perfis já existentes, **não suportado** quando sobreposto a Ligado | Não ganha nova ação, nova rolagem de ataque ou composição fora de seus consumidores atuais. Este PR não universaliza perfis. |
| Ricochete para Dano à distância | **Verificado** no mapa 2D (p. 196) | O roteiro tem um alvo, uma posição interna numa superfície sólida confirmada por ricochete e caminho desimpedido entre pontos. MidNight usa o comprimento total para a faixa de alcance. Essa é uma decisão de implementação; ocultação continua aplicável, surpresa cabe ao mestre. |
| Reversível para Aflição direta | **Verificado** no recorte (p. 196) | Fonte ainda disponível e efeito vivo vinculado ao autor e alvo exatos. Ação livre no turno com o alvo dentro do alcance no mapa; remove só as condições registradas e agenda correspondente. Antes da entrega, efeitos legados sem registro não podem ser revertidos automaticamente. |
| Indireto | **Adjudicado pelo mestre** (pp. 193–194) | A ficha não guarda origem/direção adquiridas nem existe confirmação da origem no mapa para estas variantes. Não inferir a trajetória pelo nome, pela posição do usuário ou por cobertura. |
| Outras reversões, reações com Ligado, Interposição ou contraposição conjunta | **Não suportado neste perfil** (pp. 147–148, 194–196) | Os consumidores existentes continuam disponíveis para efeitos individuais válidos. Um efeito já imposto pode manter sua oposição histórica; a ação Ligada não dispara parcialmente como reação. Interposição elegível e anúncio aberto bloqueiam a ação conjunta, sem gasto. Não remover Dano por fonte ambígua. |

## Inventário do catálogo da ficha

Custo base/rank e parâmetros abaixo são **metadados do catálogo local**, não preços canônicos para escolhas de subefeitos, variantes ou efeitos de custo variável. Resistência não é metadado uniforme do catálogo; só constam valores certificados/opiniões testáveis nos perfis acima. Não inferir resistência, alvo específico ou executor para as demais linhas.

| ID da ficha                | Base | Ação      | Alcance   | Duração     | Evidência                                                              |
| -------------------------- | ---- | --------- | --------- | ----------- | ---------------------------------------------------------------------- |
| `aflicao`                  | 1    | padrao    | perto     | instantaneo | consumidores seletivos; perfil acima                                   |
| `alongamento`              | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `ambiente`                 | 1    | padrao    | graduacao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `camuflagem`               | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `caracteristica`           | 1    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `caracteristica-aumentada` | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `compreender`              | 2    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `comunicacao`              | 4    | livre     | graduacao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `controle-sorte`           | 3    | reacao    | percepcao | instantaneo | catálogo; runtime não auditado aqui                                    |
| `crescimento`              | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `criar`                    | 2    | padrao    | distancia | sustentado  | catálogo; runtime não auditado aqui                                    |
| `cura`                     | 2    | padrao    | perto     | instantaneo | consumidores seletivos; perfil acima                                   |
| `dano`                     | 1    | padrao    | perto     | instantaneo | consumidores seletivos; perfil auditado acima                          |
| `deflexao`                 | 1    | padrao    | distancia | instantaneo | catálogo; runtime não auditado aqui                                    |
| `encolhimento`             | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `enfraquecer`              | 1    | padrao    | perto     | instantaneo | consumidores seletivos; perfil acima                                   |
| `escavacao`                | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `ilusao`                   | 1    | padrao    | percepcao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `imortalidade`             | 2    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `imunidade`                | 1    | nenhuma   | pessoal   | permanente  | projeções parciais; não certificado universalmente                     |
| `intangibilidade`          | 5    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `invocar`                  | 2    | padrao    | perto     | sustentado  | catálogo; runtime não auditado aqui                                    |
| `leitura-mental`           | 2    | padrao    | percepcao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `membros-extras`           | 1    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `morfar`                   | 5    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `mover-objeto`             | 2    | padrao    | distancia | sustentado  | consumidores seletivos; não certificado universalmente                 |
| `movimento`                | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `natacao`                  | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `nulificar`                | 1    | padrao    | distancia | instantaneo | consumidores seletivos; perfil acima                                   |
| `protecao`                 | 1    | nenhuma   | pessoal   | permanente  | projeção de defesa; não certificado universalmente                     |
| `rapidez`                  | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `regeneracao`              | 1    | nenhuma   | pessoal   | permanente  | tick de sessão em advanceEncounterTurn; não certificado universalmente |
| `salto`                    | 1    | livre     | pessoal   | instantaneo | catálogo; runtime não auditado aqui                                    |
| `sentidos`                 | 1    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `sentido-remoto`           | 1    | livre     | graduacao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `teleporte`                | 2    | movimento | graduacao | instantaneo | catálogo; runtime não auditado aqui                                    |
| `transformacao`            | 2    | padrao    | perto     | sustentado  | catálogo; runtime não auditado aqui                                    |
| `variavel`                 | 7    | padrao    | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `velocidade`               | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `voo`                      | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |

## Inventário de extras e falhas

Preços abaixo são defaults do código, antes de opções e exceções por efeito; consulte pp. 188–204. O inventário não certifica cruzar qualquer extra ou falha com qualquer efeito.

| ID local                      | Tipo  | Custo default    | Estado nesta verificação                                     |
| ----------------------------- | ----- | ---------------- | ------------------------------------------------------------ |
| `acurado`                     | extra | 1 fixo           | auditado para Dano Direto perto no recorte acima             |
| `afeta-intangivel`            | extra | 1 fixo           | catalogado; composição não certificada                       |
| `afeta-outros`                | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `afeta-tangivel`              | extra | 1 fixo           | catalogado; composição não certificada                       |
| `alcance`                     | extra | 1 fixo           | auditado para Dano Direto perto no recorte acima             |
| `alcance-estendido`           | extra | 1 fixo           | catalogado; composição não certificada                       |
| `area`                        | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `ataque`                      | extra | 0 por graduação  | catalogado; composição não certificada                       |
| `caracteristica`              | extra | 1 fixo           | catalogado; composição não certificada                       |
| `contagioso`                  | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `descritor-variavel`          | extra | 1 fixo           | catalogado; composição não certificada                       |
| `dimensional`                 | extra | 1 fixo           | catalogado; composição não certificada                       |
| `distancia-aumentada`         | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `dividido`                    | extra | 1 fixo           | catalogado; composição não certificada                       |
| `duracao-aumentada`           | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `efeito-alternativo`          | extra | 1 fixo           | +1 por alternativo estático; runtime de Dano próximo auditado |
| `efeito-secundario`           | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `condicional`                 | extra | 1 fixo           | catalogado; composição não certificada                       |
| `impenetravel`                | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `inato`                       | extra | 1 fixo           | catalogado; composição não certificada                       |
| `indireto`                    | extra | 1 fixo           | catalogado; composição não certificada                       |
| `ligado`                      | extra | 0 fixo           | catalogado; composição não certificada                       |
| `multiataque`                 | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `penetrante`                  | extra | 1 fixo           | auditado para Dano Direto perto no recorte acima             |
| `preciso`                     | extra | 1 fixo           | catalogado; composição não certificada                       |
| `reacao`                      | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `resistencia-alternativa`     | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `reversivel`                  | extra | 1 fixo           | catalogado; composição não certificada                       |
| `ricochetear`                 | extra | 1 fixo           | catalogado; composição não certificada                       |
| `seletivo`                    | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `sonifero`                    | extra | 0 por graduação  | catalogado; composição não certificada                       |
| `sustentado`                  | extra | 0 por graduação  | catalogado; composição não certificada                       |
| `sutil`                       | extra | 1 fixo           | catalogado; composição não certificada                       |
| `teleguiado`                  | extra | 1 fixo           | catalogado; composição não certificada                       |
| `traicoeiro`                  | extra | 1 fixo           | catalogado; composição não certificada                       |
| `acao-aumentada`              | falha | -1 por graduação | catalogado; composição não certificada                       |
| `alcance-diminuido`           | falha | -1 fixo          | catalogado; composição não certificada                       |
| `alcance-reduzido`            | falha | -1 por graduação | catalogado; composição não certificada                       |
| `ativacao`                    | falha | -1 fixo          | catalogado; composição não certificada                       |
| `baseado-em-agarrar`          | falha | -1 por graduação | catalogado; composição não certificada                       |
| `cansativo`                   | falha | -1 por graduação | catalogado; composição não certificada                       |
| `concentracao`                | falha | -1 por graduação | catalogado; composição não certificada                       |
| `dependente-de-sentido`       | falha | -1 por graduação | catalogado; composição não certificada                       |
| `dissipacao`                  | falha | -1 por graduação | catalogado; composição não certificada                       |
| `distracao`                   | falha | -1 por graduação | catalogado; composição não certificada                       |
| `efeito-colateral`            | falha | -1 por graduação | catalogado; composição não certificada                       |
| `exige-teste`                 | falha | -1 fixo          | catalogado; composição não certificada                       |
| `inconstante`                 | falha | -1 por graduação | catalogado; composição não certificada                       |
| `incontrolavel`               | falha | -1 por graduação | catalogado; composição não certificada                       |
| `impreciso`                   | falha | -1 fixo          | catalogado; composição não certificada                       |
| `limitado`                    | falha | -1 por graduação | catalogado; composição não certificada                       |
| `peculiaridade`               | falha | -1 fixo          | catalogado; composição não certificada                       |
| `perceptivel`                 | falha | -1 fixo          | catalogado; composição não certificada                       |
| `permanente`                  | falha | -1 por graduação | catalogado; composição não certificada                       |
| `removivel`                   | falha | -1 fixo          | catalogado; composição não certificada                       |
| `resistivel`                  | falha | -1 por graduação | catalogado; composição não certificada                       |
| `retroalimentacao`            | falha | -1 por graduação | catalogado; composição não certificada                       |
| `afeta-corporeo`              | extra | 1 fixo           | catalogado; composição não certificada                       |
| `afeta-usuario`               | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `afeta-objetos`               | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `afeta-apenas-objetos`        | extra | 0 por graduação  | catalogado; composição não certificada                       |
| `concentracao-enfraquecer`    | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `concentracao-nulificar`      | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `preciso-nulificar`           | extra | 1 fixo           | catalogado; composição não certificada                       |
| `randomizar-nulificar`        | extra | 0 por graduação  | catalogado; composição não certificada                       |
| `sustentado-nulificar`        | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `preciso-enfraquecer`         | extra | 1 fixo           | catalogado; composição não certificada                       |
| `aumentar-massa`              | extra | 1 fixo           | catalogado; composição não certificada                       |
| `incuravel`                   | extra | 1 fixo           | catalogado; composição não certificada                       |
| `persistente`                 | extra | 1 fixo           | catalogado; composição não certificada                       |
| `restaurativo`                | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `amarrar`                     | extra | 1 fixo           | catalogado; composição não certificada                       |
| `amplo`                       | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `atomico`                     | extra | 1 fixo           | catalogado; composição não certificada                       |
| `energizante`                 | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `heroico`                     | extra | 2 por graduação  | catalogado; composição não certificada                       |
| `horda`                       | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `progressiva`                 | extra | 2 por graduação  | catalogado; composição não certificada                       |
| `redirecionar`                | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `ressurreicao`                | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `estabilizar`                 | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `controlado`                  | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `condicao-extra`              | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `concentracao-aflicao`        | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `cumulativo`                  | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `seletivo-ambiente`           | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `afeta-outros-camuflagem`     | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `area-camuflagem`             | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `ataque-camuflagem`           | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `preciso-camuflagem`          | extra | 1 fixo           | catalogado; composição não certificada                       |
| `dano-mod`                    | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `efeito-alternativo-dinamico` | extra | 2 fixo           | fora do verificador estático; proposta separada no #205      |
| `estacionario`                | extra | 0 fixo           | catalogado; composição não certificada                       |
| `elo-mental`                  | extra | 1 fixo           | catalogado; composição não certificada                       |
| `forca-normal`                | extra | 1 fixo           | catalogado; composição não certificada                       |
| `independente`                | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `ligacao-sensorial`           | extra | 1 fixo           | catalogado; composição não certificada                       |
| `metamorfo`                   | extra | 1 fixo           | catalogado; composição não certificada                       |
| `movel`                       | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `mudar-direcao-velocidade`    | extra | 1 fixo           | catalogado; composição não certificada                       |
| `nao-condutor`                | extra | 1 fixo           | catalogado; composição não certificada                       |
| `percepcao-extra`             | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `portal`                      | extra | 2 por graduação  | catalogado; composição não certificada                       |
| `sacrificio`                  | extra | 1 fixo           | catalogado; composição não certificada                       |
| `sem-esforco`                 | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `simultaneo`                  | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `a-distancia-sentidos`        | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `afeta-outros-sentidos`       | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `area-sentidos`               | extra | 1 por graduação  | catalogado; composição não certificada                       |
| `dimensional-sentidos`        | extra | 1 fixo           | catalogado; composição não certificada                       |
| `inato-sentidos`              | extra | 1 fixo           | catalogado; composição não certificada                       |
| `empatico`                    | falha | -1 por graduação | catalogado; composição não certificada                       |
| `fonte`                       | falha | -1 por graduação | catalogado; composição não certificada                       |
| `caracteristica-diminuida`    | falha | -1 fixo          | catalogado; composição não certificada                       |
| `limitado-aumentada`          | falha | -1 por graduação | catalogado; composição não certificada                       |
| `grau-limitado`               | falha | -1 por graduação | catalogado; composição não certificada                       |
| `recuperacao-instantanea`     | falha | -1 por graduação | catalogado; composição não certificada                       |
| `limitado-camuflagem`         | falha | -1 por graduação | catalogado; composição não certificada                       |
| `mesclar`                     | falha | -1 por graduação | catalogado; composição não certificada                       |
| `parcial-camuflagem`          | falha | -1 por graduação | catalogado; composição não certificada                       |
| `passiva-camuflagem`          | falha | -1 por graduação | catalogado; composição não certificada                       |
| `resistivel-camuflagem`       | falha | -1 por graduação | catalogado; composição não certificada                       |
| `inconstante-sentidos`        | falha | -1 por graduação | catalogado; composição não certificada                       |
| `limitado-sentidos`           | falha | -1 por graduação | catalogado; composição não certificada                       |
| `perceptivel-sentidos`        | falha | -1 fixo          | catalogado; composição não certificada                       |

## Reproduzir

Confira `static-array-readiness.test.ts` para limites negativos/pressupostos de custo e `execute-character-damage-attack.test.ts` para a resolução existente. A visualização na ficha não altera gasto de ações, seleção em combate, supressão ou poderes antigos.

## Diagnóstico no editor e na importação (#262)

Em **Regras do perfil**, o editor separa a tabela do Handbook do que o
motor de fato verifica. Valores dependentes de opção, sentido, componente
ou traço não recebem custo total certificado pelo catálogo. O mesmo
diagnóstico integra o relatório mecânico da ficha. Na importação, uma
configuração incompatível com o catálogo gera aviso no caminho do poder,
sem editar o original, recalcular seus PP ou recusar o pacote.

O auditor de custo é separado do cálculo salvo. Ele aplica os ajustes por
graduação antes de precificar cada faixa comprovada, e os valores fixos
por último. No recorte direto de Dano, confere os PP por graduação e os
extras fixos antes de exibir o detalhamento. Não presume a sobreposição
de graduações parciais, arbitragem em faixa fracionária ou os limites
especiais de Arranjo/Removível. Não substitui o resolvedor nem certifica
todas as combinações reconhecidas pelo editor.

A taxa-base salva de Transformação é comparada às opções de 2 a 5 PP por
graduação, mas a escolha específica continua contextual. Para Acurado,
Alcance e Penetrante, a taxa fixa é conferida conforme o valor aplicado
pelo cálculo real. Escopos vazios ou ausentes são tratados como
irrestritos, tal como no cálculo salvo: se atingirem um efeito
incompatível, a importação avisa sem corrigir a ficha. Valores por
componente de Ambiente não representam limites do preço agregado.
