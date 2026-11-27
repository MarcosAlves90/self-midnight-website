# Duração de Proteção no Encontro

Referência canônica: Deluxe Hero’s Handbook, pp. 145 (ação livre), 147
(durações) e 174 (Proteção). Este recorte cobre Proteção pessoal com ação
livre ou sem ação na ficha e duração efetiva sustentada ou contínua. A
Proteção permanente continua sempre ativa no cálculo já existente e não
pode ser gerenciada. Não muda a resolução de Dano instantâneo nem a
concentração já implementada em determinados ataques.

- **Sustentada:** ativar conta como a manutenção da primeira rodada.
  Nas próximas rodadas, marque Manter no turno do titular. Sem
  manutenção, termina no fechamento daquele turno. Se o personagem
  ficar impossibilitado de ações livres, termina imediatamente e não
  se reativa sozinho. Uma nova ação válida pode ativá-la novamente.
- **Contínua:** uma vez ativa, permanece sem manutenção, mesmo se o
  titular não puder agir. O titular ou o mestre pode encerrar no turno
  do personagem quando ele puder executar uma ação livre.
- O servidor (ou o mesmo redutor no repositório local) valida titular,
  turno, duração, ação e idempotência. Graduação e Impenetrável vêm do
  perfil pessoal capturado da ficha na criação do encontro, nunca do
  comando. A projeção de Resistência usa apenas o estado persistido.
- A reabertura mantém estado, manutenção, recibos da rodada atual e as
  últimas 64 transições de cada efeito. Ações automáticas não criam
  recibos de usuário. Quando a causa é uma condição aplicada fora do
  controlador de turnos, não se inventa um número de rodada no evento.
  Os recibos não podem reexecutar a ativação depois do encerramento;
  solicitações de rodadas anteriores não operam no turno novo.
- Encontros criados antes desse perfil não ativam poderes por
  suposição. Crie um novo encontro com a ficha. Não é suporte geral
  para outros efeitos, variantes de ações/alcances, alternância,
  Countering ou mudança de alcance.
