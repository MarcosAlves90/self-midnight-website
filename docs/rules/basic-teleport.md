# Teleporte simples no Encontro

No mapa, o mestre do encontro pode usar **Usar Teleporte simples** no personagem ativo, com origem marcada. Confirma que o destino está livre, no mesmo plano e é bem conhecido ou percebido com precisão; esta fatia é para o personagem no solo, sem passageiros ou carga adicional. O Teleporte gasta uma ação de movimento, move só o personagem e não cruza os obstáculos entre origem e destino. Por se tratar de um mapa 2D, o motor valida se o ponto de chegada coincide com outro marcador ou barreira, não a física de volumes ou a visão do personagem. Reposicionar um token manualmente continua disponível separadamente.

O Handbook Deluxe (pp. 11 e 183 impressas) define Teleporte como instantâneo, com alcance de distância igual à graduação do efeito e duas unidades de custo por graduação. O motor usa os valores impressos para graduações 1–30, em pés, sem somar graduações de poderes distintos. O estado do encontro, a ficha vinculada ao personagem e a versão do comando vêm de fonte confiável no fluxo publicado; a implementação local aplica as mesmas regras e rejeita submissões concorrentes na mesma versão. Ataques, resistência e rolagens não fazem parte deste fluxo.

Este recorte não cobre destinos aéreos ou entre planos, modificadores (por exemplo, Preciso, Estendido, Portal, alteração de direção/velocidade e Massa Aumentada), passageiros, cargas, arrays, dispositivos, veículos ou situações de movimento/ação comprometida. Não altera orientação, velocidade, condições nem estado dos demais marcadores. Em particular, não use este fluxo para encerrar uma queda ou escapar de uma restrição que o mapa ainda não modela; adjudique esses casos manualmente.

## Integração com Salto simples

Teleporte e Salto simples (#231) partem da mesma versão da main e usam os mesmos pontos de entrada do mapa. Após um deles entrar na main, preservar ambos os comandos distintos no mapa, no parser, na autorização, na rota publicada e no repositório local. Salto confirma o trajeto e não gasta movimento; Teleporte confirma o destino e gasta movimento, sem percorrer o caminho. Não encadear estes PRs nem usar a validação de trajeto de um como regra do outro.
