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

## Mobilidade, alcance e objetos (#263)

Páginas impressas do *Deluxe Hero’s Handbook*, 3ª edição. **Verificado** é um
fluxo executável no Encontro; **parcial** indica que o motor executa apenas
a parte indicada. **Adjudicado pelo mestre** exige uma decisão da mesa, não
uma inferência por nome. **Não suportado** não se torna válido por estar na
ficha.

| Perfil e subseção canônica | Cobertura no Encontro |
| --- | --- |
| **Burrowing** (p. 151) | **Verificado** no plano de uma região confirmada: velocidade = graduação −5 em terra solta, −6 em terra compactada e −7 em rocha. Move uma vez e respeita redução de velocidade, impedimentos, posição ocupada e paredes mapeadas. Túneis reutilizáveis, profundidade, extras e transição entre meios são **adjudicados pelo mestre**. |
| **Flight** (p. 161) e **Speed** (p. 180) | **Verificado** no corredor aéreo ou superfície terrestre confirmada, respectivamente: velocidade pela graduação e tabela da p. 11, uma ação de movimento e restrições vigentes. Os consumidores anteriores de Investida continuam. Altura, queda e transição aéreo/terrestre são **parciais**: o plano não modela altitude ou colisão em três dimensões. |
| **Swimming** (p. 183) | **Verificado** em trecho confirmado de água comum: graduação −2, sem conceder respiração. Correnteza, resgate, testes excepcionais de Atletismo e exposição não são inferidos pelo mapa e ficam com o **mestre**. |
| **Movement: Water-Walking** (p. 173) | **Verificado** na variante independente com 1 ou 2 graduações compradas, em pé, na superfície de água confirmada, à velocidade terrestre atual. A distinção passiva de afundar ou não ao cair, outros líquidos e os demais subefeitos de Movement são **adjudicados pelo mestre**, com viagem no tempo, espaço e dimensões explicitamente narrativa (pp. 172–173). |
| **Elongation** (p. 158) | **Parcial:** ação livre para ativar, manter e recolher; soma o tamanho normal confirmado à graduação de distância. Aumenta o alcance de Dano, Aflição e Enfraquecer diretos de perto sem atravessar bloqueios; alcance básico e penalidades de ocultação continuam valendo. Agarrar (+1 por graduação limitado pelo NP), mudanças temporárias de tamanho, trajetos não retilíneos e outras composições ficam com o **mestre**. |
| **Leaping: Full Power** (p. 167, não pp. 158–162) | **Verificado** o Salto plano básico e Potência Total: ação livre, graduação −2 pela tabela (p. 11); Potência Total exige exatamente o máximo adquirido, e não vira um salto menor. O mestre confirma aterrissagem e trajeto; o motor recusa uma posição ocupada ou parede registrada no recorte plano. Tempo no ar acima da distância 7, Acrobacia obrigatória, carregar outros e saltar por cima de uma parede sem altitude registrada são **adjudicados pelo mestre**. |
| **Teleport: Extended, Easy** (pp. 183–184) | **Verificado:** básico continua cobrando uma ação de movimento; Estendido comprado soma oito graduações e exige o movimento e a ação padrão convertida no mesmo turno. Pasmo e Vulnerável duram até o início do próximo turno do autor, salvo Fácil comprado. Verifica destino e não atravessa as casas intermediárias. Portais, passageiros, Massa Aumentada, Meio, destino impreciso e uso narrativo sem coordenadas são **não suportados** no executor. |
| **Create** (pp. 154–155) | **Verificado** objeto simples, básico, sustentado, com material e forma aceitos pelo mestre; volume limitado pela graduação, massa igual ao volume e Resistência do poder. Não ganha iniciativa. Pode sofrer Dano e ser recriado por nova ação padrão, sem teste fictício de Tecnologia; some ao terminar a sustentação ou perder a fonte. Cobertura, aprisionamento, carga estrutural, ataque por queda, extras e volumes com geometria complexa são **adjudicados pelo mestre**. |
| **Move Object** (pp. 171–172) | **Verificado** reposicionar objeto inanimado, medido e desassistido: força efetiva igual à graduação, ação padrão e alcance/caminho confirmados. Não gera Dano, não prende nem suspende um objeto no ar. Inclui um token sustentado por Criar enquanto sua fonte estiver ativa. Arremesso, levitação, agarrar e extras são **não suportados** neste fluxo. |
| **Transform** (p. 184) | **Verificado** material de objeto inanimado e desassistido, massa até graduação −6, de perto. A variante de 2 PP exige o par exato autorizado pelo mestre; a de 5 PP aceita os materiais tabelados. É sustentada: ao terminar, a matéria volta à original sem sobrescrevê-la. Categorias de 3/4 PP, superligas sem Resistência exata, objetos carregados, seres animados e regras variáveis são **adjudicados pelo mestre**. |
| **Nullify sobre esses objetos e efeitos de alcance** (pp. 173–174) | **Parcial:** perda de Device, interrupção por condição e falta de manutenção realmente invalidam a projeção; as rotas de Nulificar reconciliam as fontes afetadas pelo motor já existente. O alvo direto de Nulificar sobre o token de Criar, Transformação, Alongamento ou demais variantes novas não é certificado como parte deste fluxo. |

No MidNight, regiões são retângulos fechados e não se sobrepõem; o trecho
retilíneo inteiro deve caber numa região compatível. O GM registra tipo e
limites, não uma descrição interpretada pelo motor. São decisões do modelo
2D, não regras do Handbook. Para alcance de perto, quando duas projeções
são aplicáveis, usa-se o maior alcance verificado em vez de somar extensões
sem uma regra conjunta confirmada. Fichas congeladas em encontros antigos
podem precisar de um novo encontro para registrar coberturas de movimento
adicionadas depois; o histórico do encontro não é regravado.

No turno, **Movimento e alcance** ativa e mantém a fonte antes de pedir
um destino. **Poderes sobre objetos** usa os poderes reais da ficha ativa;
só o mestre vê as opções de material, colocação e massa. O autor pode
manter ou recriar o próprio objeto. Um meio não confirmado, uma versão
obsoleta ou uma fonte interrompida não validam uma ação.

## Efeitos pessoais e defesas reativas (#264)

Referências em páginas impressas do *Deluxe Hero’s Handbook*, 3ª edição. Os
recortes abaixo não alteram a ficha comprada e distinguem regra do Handbook
de limitações do modelo do encontro.

| Perfil | Cobertura e limites |
| --- | --- |
| **Growth** (p. 162) e **Shrinking** (p. 180) | **Verificado** para uma fonte pessoal básica sustentada: ação livre, manutenção por turno, tamanho do token separado do tamanho normal, projeção de Força e Vigor, resistência do Construct sem Vigor, Esquiva/Aparar, velocidade terrestre e perícias pertinentes. Respeita o NP (p. 25), não salva o bônus temporário na ficha nem congela Força no recibo de um agarrão. O mapa não deduz a ocupação de veículos, uma massa de Shrinking não quantificada em p. 180, geometria 3D ou proporções fora do intervalo suportado. |
| **Enhanced Trait** (pp. 158–159) | **Verificado** para fonte pessoal básica sustentada com distribuição explícita de habilidades, defesas ou perícias identificáveis. Verifica graduação, preço da categoria, ausência de traço, sobreposição direta, fonte e NP. Não se acumulam dois pagamentos no mesmo traço neste recorte. Iniciativa após início de combate, especializações sem chave exata, grupos de vantagens, extras e permanente são **adjudicados pelo mestre**. |
| **Morph** (pp. 170–171) | **Verificado** Morfar 1 com uma aparência registrada na ficha, exibida no token durante a sustentação, sem mudar atributos ou tamanho. O bônus canônico de +20 só é aplicável a Enganação para se disfarçar como essa forma. A identificação desse contexto é **adjudicada pelo mestre**, não um bônus para toda Enganação. Grupos de formas, imagens e Metamorfose não são deduzidos. |
| **Insubstantial** (pp. 166–167, 188) | **Parcial**: formas fluida e gasosa básicas, sustentadas, com uma mudança voluntária por rodada. A forma gasosa não usa Força e ignora Dano direto declarado Físico, salvo Afeta Intangível (metade ou todo o efeito); Energia e Área não recebem essa imunidade. Natureza ambígua não concede imunidade e requer adjudicação. Escapar por aberturas, respirar, travessia tridimensional e as formas Energia/Incorpórea (3/4) não são automatizados. Consumidores compostos, adiados e fora do perfil direto não herdam uma imunidade genérica. |
| **Deflect** (pp. 25, 157) | **Verificado** o preparo de uma Deflexão pessoal independente para si ou outro personagem posicionado: uma ação padrão, alcance do defletor ao protegido, –2/–5 pelas faixas, recálculo de linha de efeito e NP. Contra Dano, Aflição e Enfraquecer diretos com Esquiva/Aparar, usa o teste oposto de Defend (d20 ≤ 10 soma 10), sem pagar de novo uma reação. Expira quando o turno retorna ao defletor ou a fonte se perde. O recorte não aumenta o limite de NP de ninguém, não soma duas Deflexões e conserva uma defesa normal melhor. Área, Percepção, Reflect/Redirect e resolução de alvos indefesos ficam fora dessa automação. |
| **Immunity** (p. 165) | **Verificado** para os perfis permanentes comprados e declarados: doença/veneno (1), críticos/sufocamento (2), só Dano de fogo (5) e efeitos de fogo (10), nos consumidores diretos de Dano/Aflição e nas exposições tipadas de veneno/sufocamento. Não rola resistência quando a cobertura confere; imunidade a crítico não impede um acerto normal. Ausência de perfil, origem ambígua ou Device indisponível não confere imunidade. Outras coberturas, meia eficácia, reflexo e defesas contra efeitos compostos não são inferidos. |
| **Luck Control**, Conceder (pp. 167–168) | **Verificado** na variante independente de uma graduação: o mestre confirma o assentimento do doador e a percepção precisa do destinatário, a linha de efeito é revalidada, e exatamente um ponto existente passa para o outro personagem. Uma vez por doador/destinatário/rodada, inclusive fora do próprio turno e sem gastar ação padrão, de movimento ou livre. Duplicidade, versão antiga, saldo vazio e fonte indisponível não mudam saldos. Gastar em nome do outro, forçar nova rolagem, negar outro gasto/complicação, Luck Extra e Área são **adjudicados pelo mestre**, não parte de Conceder. |

**Proteção e Regeneração** (pp. 174–175) mantêm seus fluxos existentes. A
expiração no encontro agora concilia efeitos pessoais, Deflexão e objetos
sustentados nos caminhos que já reavaliam a disponibilidade da fonte. As
opções mostram apenas perfis comprados compatíveis; isso não transforma
qualquer arranjo ou modificador possível em uma opção de execução.

## Sentidos e informação no Encontro (#266)

As páginas abaixo são as impressas no *Deluxe Hero’s Handbook*, 3ª edição.
O mestre abre **Sentidos e mensagens privadas** no console, escolhe o titular
e consulta as opções compradas naquela ficha. Ver um vulto, identificá-lo e
ter linha de efeito são decisões diferentes. O painel não revela por conta
própria onde há um alvo desconhecido nem altera o mapa compartilhado.

| Perfil | Cobertura e limites |
| --- | --- |
| **Sentidos** (pp. 145, 176–179) | **Verificado:** visão comum localiza, audição comum nota sem localizar, Rádio comprado detecta o canal sem ficar Acurado, Acurado 2 pode ser vinculado à audição comum, Contra-Ataca Ilusão 2 pode ser vinculado à visão. O mestre confirma o estímulo e se o sentido está obstruído. Alcance de testes comuns, detalhamento narrativo, sentidos especializados e outras combinações são **adjudicados pelo mestre**. |
| **Camuflagem** (p. 153; pp. 244–245) | **Verificado:** perfil pessoal básico, sustentado, contra audição comum (1), visão comum (2), tipo não visual elegível (2) ou visual (4); não concede Camuflagem tátil. O resultado aplica o sentido ou tipo exato, não torna a pessoa invisível para todos. Flaws, Área, Ataque e combinações são **fora deste perfil automatizado**. |
| **Sentido Remoto** (pp. 11, 175–176) | **Verificado:** um tipo comprado; visual requer 2 PP por graduação. Desloca o ponto com ação livre, valida a distância em pés pela tabela (60/120/250 nas três primeiras graduações), usa o sentido compatível e deixa o titular Vulnerável. A defesa volta ao normal ao encerrar, perder a fonte ou deixar de manter o efeito; outras causas de Vulnerável permanecem. O ponto e o alvo da observação não são publicados. Percepção tridimensional, Insight de quem sente a observação, Conduit, Simultaneous e efeitos lançados à distância por essa via são **adjudicados pelo mestre**, não automatizados. |
| **Comunicação** (pp. 151–152) | **Verificado:** transmissão básica individual com meio comprado, alcance, destinatário capaz de receber, anuência, entendimento e canal confirmado. Mede 100 pés ou uma milha no mapa; escalas 3–5 são **confirmadas pelo mestre**. Recepção mental exige consciência; recepção por rádio pode vir do Sentido Rádio comprado. Outras formas de recepção não identificadas, interceptação, Área, comunicação em paralelo e diferenças de plano ficam na mesa. O recurso registra a transmissão aprovada, não substitui as falas dos jogadores. |
| **Compreender** (pp. 152–153) | **Verificado:** a direção de uso compatível com a distribuição em Idiomas, sem gastar ação nem inventar a mensagem. Uma única graduação não concede falar e compreender juntos. Falar deve ser distinguido de interpretar quem fala. Animais, espíritos, plantas, máquinas e objetos continuam sob **adjudicação do mestre**. |
| **Leitura Mental** (pp. 169–170) | **Verificado:** alvo e sentido preciso local, linha de efeito, ação padrão, efeito oposto à Vontade, quatro graus de contato e Esforço Extra real após falha grave. O mestre registra a resistência de Vontade no fim do turno concluído do alvo, apenas uma vez para aquele turno; é possível manter no turno do titular. Só o leitor recebe o grau de contato. Memórias e pensamentos não são fabricados; cabe ao mestre revelá-los. A variante por Sentido Remoto, Cumulativo, Elo Sensorial e outros modificadores ficam **fora da automação**. |
| **Ilusão** (pp. 163–164; p. 177) | **Verificado:** um tipo comprado, inclusive visual com preço correto, volume no limite da graduação, ação padrão inicial e manutenção livre (estática) ou padrão (ativa). Intuição contra 10 + graduação após interação, prova ou sentido que detecta ilusão, e +5 mediante aviso confirmado de quem desvendou. Renovar a mesma ilusão não libera nova rolagem de graça. A revelação não identifica o autor da ilusão; nenhuma ilusão vira objeto, luz, ferimento ou obstáculo no mapa. A área percebida e a interação real são **confirmadas pelo mestre**. Versões com múltiplos tipos/extras não são inferidas. |

**Audiência e persistência:** online, a mensagem e os recibos vinculados às
fichas ficam fora do documento compartilhado e do histórico público. O
servidor revalida o mestre do encontro e o vínculo atual de cada pessoa; um
administrador geral não recebe acesso por seu cargo. A mensagem vai a quem
envia e a quem recebe, além do mestre. Uma tentativa de Leitura Mental não
avisa o alvo por padrão; uma observação sem êxito não confirma a existência
do personagem investigado. A leitura da caixa de entrada é limitada às
versões recentes. No modo local (sem servidor), registros privados ficam
apenas na memória da aba e desaparecem ao recarregar. A ficha original não
é reescrita.

## Ambiente, Invocar e Variável no Encontro (#265)

Referências em páginas impressas do *Mutants & Masterminds Deluxe Hero’s Handbook*, 3ª edição. Na ficha, configure o efeito adquirido antes de consultar **Poderes pessoais → Poderes de cena** no Encontro. As opções são da ficha ativa e do estado atual; depois de uma mudança no encontro, atualize os poderes. Ativar Ambiente e Invocar ou configurar Variável usa uma ação padrão. Os efeitos em cena não editam a ficha original.

| Perfil canônico | Cobertura e limites no MidNight |
| --- | --- |
| **Environment**: área, movimento e temperatura (pp. 11, 159–160, 238) | **Verificado** para uma modalidade e intensidade compradas, 1 ou 2 PP por graduação. Raio de 30, 60, 120 ou 250 pés nas quatro primeiras graduações, centrado na posição atual do titular. A manutenção é livre por turno. Movimento inteiramente no campo perde uma ou duas graduações de velocidade; o trecho misto não recebe uma redução presumida. Calor/frio online usam **Executar perigo ambiental**: o servidor confere fonte vigente, alvo no raio e intensidade comprada antes de registrar e resolver Fortitude. A mesa confirma o tempo de exposição contínua e a imunidade contextual; o sistema não usa o relógio do computador. |
| **Environment**: Luz e Visibilidade (pp. 147–148, 160) | **Parcial**: pela posição, o painel mostra a penalidade de −2/−5 para testes de Percepção e a prévia da escuridão natural informada pelo mestre. Luz básica reduz ocultação natural um passo; maior elimina a escuridão natural. Não muda automaticamente a ocultação de ataques nem trata névoa como escuridão. Aplicar a penalidade a um teste situacional ou extinguir poder com descritor de escuridão exige, respectivamente, adjudicação da mesa ou contraposição bem-sucedida; o motor não atribui o descritor nem cancela efeitos pela presença da Luz. |
| **Summon** (pp. 180–182, 245) | **Verificado online** para um capanga de modelo aprovado, vinculado à campanha do mestre e à versão da ficha. Comprar custa 2 PP/graduação; o modelo tem até 15 PP por graduação do efeito e NP igual ou menor, sem seus próprios capangas. O espaço livre adjacente precisa estar confirmado no mapa plano, a iniciativa é própria, age a partir da próxima rodada e é Tonto. Dar uma ordem custa movimento ao titular; não simula a estratégia ou a conclusão da ordem. Sustentar é livre. O capanga incapacitado sai e não pode ser invocado até recuperação total, confirmada pelo mestre. O mesmo token preserva iniciativa e histórico pertinente ao voltar. A mesma ficha de capanga permanece vinculada à primeira fonte no encontro, inclusive depois da dispensa, para que outra fonte não contorne morte, recuperação ou iniciativa. Modelo local não verificável, Heroico, Horda, Tipos Variáveis, vários capangas de uma mesma fonte e opções de posicionamento 3D são **não suportados** neste executor. |
| **Variable** (pp. 184–185) | **Verificado** para Variável básico comprado (7 PP por graduação) no escopo motor, vital ou mental autorizado pelo mestre, com opções de Característica Aumentada selecionáveis e custo calculado pelo motor. Capacidade de 5 PP/graduação; seleções duplicadas ou fora do escopo, efeitos livres e ultrapassar o NP são recusados. Configuração padrão no próprio turno; manutenção livre. As formas são um recorte do MidNight, não uma lista definida pelo livro. Não interfere no Arranjo Dinâmico (p. 190). Extras de ação, forma ilimitada e poderes declarados no comando são **não suportados**. |
| **Nullify** direto e perda da fonte (pp. 173–174, 181) | **Verificado** no recorte de Nulificar direto instantâneo: requer o descritor compatível e o teste oposto já usados para os demais poderes. O sucesso encerra apenas a manifestação vigente de Ambiente, Invocar ou Variável; não apaga efeitos já resolvidos, concede cura ou impede uma nova ativação válida. Fim da sustentação ou perda rastreada da fonte também encerra a projeção. Nulificar por Área/Simultâneo, Concentração nesses três perfis e a integração universal com todas as manifestações permanecem **não suportados** para esse recorte. |
| **Extra Limbs** e **Feature** (pp. 160–161) | **Adjudicado pelo mestre**: cada graduação de Membros Extras concede um membro manipulador, não ações extras; dá os benefícios de Agarrar Aprimorado. Usar todos dá +1 por graduação (máximo +5) ao teste de Agarrar. Membros adicionais são a mão não dominante salvo Ambidestria; o motor não presume quais membros foram usados. Característica concede uma utilidade menor aceita pelo mestre, não um bônus arbitrário nem um descritor sem efeito mecânico. Não há executor genérico para esses perfis neste PR; apenas o custo da ficha não comprova execução. |

As modalidades compostas de Ambiente, Seletivo, rotas que cruzam uma
fronteira do campo, altura e descritores sem correspondência na cena
são tratados pelo mestre, sem aumentar o orçamento ou a ação de ninguém.
Os demais efeitos e modificadores continuam classificados no inventário
abaixo, sem novo suporte por semelhança de nomes.

## Inventário do catálogo da ficha

Custo base/rank e parâmetros abaixo são **metadados do catálogo local**, não preços canônicos para escolhas de subefeitos, variantes ou efeitos de custo variável. Resistência não é metadado uniforme do catálogo; só constam valores certificados/opiniões testáveis nos perfis acima. Não inferir resistência, alvo específico ou executor para as demais linhas.

| ID da ficha                | Base | Ação      | Alcance   | Duração     | Evidência                                                              |
| -------------------------- | ---- | --------- | --------- | ----------- | ---------------------------------------------------------------------- |
| `aflicao`                  | 1    | padrao    | perto     | instantaneo | consumidores seletivos; perfil acima                                   |
| `alongamento`              | 1    | livre     | pessoal   | sustentado  | perfil e limites na seção #263 |
| `ambiente`                 | 1    | padrao    | graduacao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `camuflagem`               | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `caracteristica`           | 1    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `caracteristica-aumentada` | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `compreender`              | 2    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `comunicacao`              | 4    | livre     | graduacao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `controle-sorte`           | 3    | reacao    | percepcao | instantaneo | catálogo; runtime não auditado aqui                                    |
| `crescimento`              | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `criar`                    | 2    | padrao    | distancia | sustentado  | perfil e limites na seção #263 |
| `cura`                     | 2    | padrao    | perto     | instantaneo | consumidores seletivos; perfil acima                                   |
| `dano`                     | 1    | padrao    | perto     | instantaneo | consumidores seletivos; perfil auditado acima                          |
| `deflexao`                 | 1    | padrao    | distancia | instantaneo | catálogo; runtime não auditado aqui                                    |
| `encolhimento`             | 2    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `enfraquecer`              | 1    | padrao    | perto     | instantaneo | consumidores seletivos; perfil acima                                   |
| `escavacao`                | 1    | livre     | pessoal   | sustentado  | perfil e limites na seção #263 |
| `ilusao`                   | 1    | padrao    | percepcao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `imortalidade`             | 2    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `imunidade`                | 1    | nenhuma   | pessoal   | permanente  | projeções parciais; não certificado universalmente                     |
| `intangibilidade`          | 5    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `invocar`                  | 2    | padrao    | perto     | sustentado  | catálogo; runtime não auditado aqui                                    |
| `leitura-mental`           | 2    | padrao    | percepcao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `membros-extras`           | 1    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `morfar`                   | 5    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `mover-objeto`             | 2    | padrao    | distancia | sustentado  | perfil e limites na seção #263 |
| `movimento`                | 2    | livre     | pessoal   | sustentado  | perfil e limites na seção #263 |
| `natacao`                  | 1    | livre     | pessoal   | sustentado  | perfil e limites na seção #263 |
| `nulificar`                | 1    | padrao    | distancia | instantaneo | consumidores seletivos; perfil acima                                   |
| `protecao`                 | 1    | nenhuma   | pessoal   | permanente  | projeção de defesa; não certificado universalmente                     |
| `rapidez`                  | 1    | livre     | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `regeneracao`              | 1    | nenhuma   | pessoal   | permanente  | tick de sessão em advanceEncounterTurn; não certificado universalmente |
| `salto`                    | 1    | livre     | pessoal   | instantaneo | perfil e limites na seção #263 |
| `sentidos`                 | 1    | nenhuma   | pessoal   | permanente  | catálogo; runtime não auditado aqui                                    |
| `sentido-remoto`           | 1    | livre     | graduacao | sustentado  | catálogo; runtime não auditado aqui                                    |
| `teleporte`                | 2    | movimento | graduacao | instantaneo | perfil e limites na seção #263 |
| `transformacao`            | 2    | padrao    | perto     | sustentado  | perfil e limites na seção #263 |
| `variavel`                 | 7    | padrao    | pessoal   | sustentado  | catálogo; runtime não auditado aqui                                    |
| `velocidade`               | 1    | livre     | pessoal   | sustentado  | perfil e limites na seção #263 |
| `voo`                      | 2    | livre     | pessoal   | sustentado  | perfil e limites na seção #263 |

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
| `teleporte-estendido`        | extra | 1 por graduação  | executável no recorte independente, p. 183                   |
| `teleporte-facil`            | extra | 1 por graduação  | executável com Estendido no mesmo poder, p. 183               |
| `salto-potencia-total`       | falha | -1 fixo          | executável com distância exata no mapa plano, p. 167          |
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
