# Geometria de Área no mapa

## Decisão do projeto

O #133 aprovou preservar a projeção 2D de mapas e registros antigos.
Em Nulificar em Área, o mestre pode confirmar alturas sem salvar uma
coordenada vertical no personagem. Nenhum Z histórico é inferido. Esse
modo é opcional e não altera o comportamento planar dos formatos já existentes
nem segmentos de barreira sem altura. A decisão de produto define como
representar os volumes; o Handbook define seus tamanhos.

## Handbook Deluxe (p. 191)

| Forma | Dimensão base | Projeção com alturas |
| --- | --- | --- |
| Explosão (Burst) | Raio 30 pés | Esfera; hemisfério superior se lançada no chão nivelado |
| Nuvem (Cloud) | Raio 15 pés; um pulso na rodada seguinte | Esfera ou hemisfério; guarda origem e reavalia altura e barreira atuais |
| Cilindro (Cylinder) | Raio e altura de 30 pés | Inclui base e topo, mais as bordas do raio |
| Cone | Comprimento, largura e altura de 60 pés; altura reduzida pela metade no chão | Cone circular no rumo horizontal indicado; metade superior no chão nivelado |
| Linha (Line) | Comprimento 30 pés, largura 6 pés; crescem separadamente | O livro não determina a seção vertical. No perfil elevado, o MidNight usa a largura como diâmetro perpendicular ao rumo horizontal |
| Área de Percepção | Alvos capazes de perceber o ponto pelo sentido escolhido | Sem volume. Esquiva bem-sucedida evita todo o efeito. Não é alcance de Percepção (pp. 191–192), que usa a percepção do conjurador para posicionar a área |

Os ranks extras que o motor já aplica continuam determinando as
dimensões. A origem usa o alcance curto no espaço, inclusive Z. O servidor
e a prévia testam a mesma geometria inclusiva com pés inteiros. X/Y
continuam vindo das posições salvas; o mestre confirma alturas e não
pode informar raio ou volume arbitrário. O lançamento guarda um registro
com a seleção derivada para replay.

Cobertura e ocultação são distintas (Handbook pp. 245–246). Na projeção
2D, o motor mantém as barreiras da linha de efeito. Na elevada, como as
barreiras antigas não têm dimensão vertical, o mestre marca apenas
obstruções sólidas que bloqueiam totalmente aquele alvo. Não marque
fumaça, escuridão ou mera cobertura parcial como barreira total. Não há
modificador automático novo para situações parciais.

## Pulso seguinte de Nuvem elevada

Ao chegar à próxima rodada e ao turno de um alvo devido, o mestre recebe
a confirmação antes de avançar. A Nuvem continua no centro original.
Nuvens elevadas lançadas em centros distintos mantêm revisões separadas.
A altura daquele alvo deve ser informada de novo, mesmo se não mudou.
Pode sair ou entrar no volume conforme posição e altura atuais; sem
confirmação não se consome o turno nem se rola resistência. O resultado
registra a altura usada e a barreira para reabertura/replay. Nuvem planar,
já salva ou recém-lançada, segue sem confirmação.
