# Bônus de Esforço Extra no Dano direto

O Deluxe Hero’s Handbook, pp. 19–20, permite declarar Esforço Extra como ação
livre durante o próprio turno, uma vez por turno. O Bônus é aplicado a uma só
rolagem: +2, promoção de um bônus de +2 para +5, cancelamento de −2 ou redução
de −5 para −2. Por padrão o fluxo escolhe o maior ganho entre as circunstâncias
que o ataque de Dano direto já calcula (alcance, condições e Ajudar), priorizando
reduzir a penalidade maior em caso de empate. Não muda a graduação de nenhum
efeito, graduação de habilidade, Acurado, a troca de Ataque Poderoso, nem a
rolagem de resistência.

Na opção de Dano direto, o jogador pode selecionar **Atacar com Esforço Extra**.
A opção usa a versão do encontro exibida; o servidor confirma o dono da ficha e
o turno ativo, valida o poder e o alcance pelo estado real, e salva a rolagem e
o custo juntos. Acertar ou errar usa a mesma declaração. Declarar numa versão
antiga não usa a ação nem faz rolagem. O identificador de turno é o mesmo de
Ação (#189); ambas compartilham o registro existente, sem dependência da
publicação daquela opção.

A fadiga é agendada pelo registro existente. Ela não é aplicada imediatamente:
no início do próximo turno do herói, o mecanismo compartilhado resolve
Fatigado → Exausto → Incapacitado conforme o estado, ou permite evitar a fadiga
com um Ponto Heroico pela opção já disponível no avanço de turno.

Não implementa outros benefícios de Esforço Extra nem oferece Bônus nas fichas
fora do encontro ou em outras famílias de efeito. Área, Percepção, Dividido,
Multiataque, veículos e ataques a objetos não usam este fluxo.

## Integração com Interpor (#226)

Se o acerto abrir uma janela de Interpor, a rolagem já recebeu o Bônus. Salve
o registro de Esforço Extra junto com esse acerto, antes de abrir a janela.
A decisão de interpor ou encerrar a janela não rola o ataque novamente, não
consome outro Bônus e não agenda outra fadiga. Uma repetição da solicitação
original após o acerto salvo deve continuar sem efeito.

A Investida permanece disponível separadamente; combinar Investida com este fluxo de Bônus ainda não é suportado.
