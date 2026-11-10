# Ataque Poderoso — Enfraquecer Multiattack/Split

## Autoridade canônica

Fonte primária: _Mutants & Masterminds Deluxe Hero’s Handbook_ (2013), páginas impressas 139, 186, 195–196 e 250.

- Ataque Poderoso troca −N no bônus de ataque por +N no bônus de efeito; o limite é 2, ou 5 com a vantagem. N não pode reduzir o bônus de ataque abaixo de +0 nem elevar o efeito acima do dobro do rank-base.
- Weaken resolve resistência e máximo de PP perdidos com o rank efetivo do efeito.
- Multiattack usa uma penalidade separada pelo número de alvos em cada check.
- Split divide o rank entre alvos e usa uma única rolagem de ataque comparada com cada defesa.
- O Handbook não publica uma ruling explícita para a composição de Ataque Poderoso com Weaken e Multiattack/Split. As composições abaixo são decisões do Midnight, não RAW confirmado.

## Decisões de composição Midnight

### Enfraquecer Multiattack

- N é compartilhado pela ação e validado contra o menor bônus server-derived entre os checks escolhidos, antes da penalidade independente por quantidade de alvos.
- O mesmo N altera cada check; a penalidade de Multiattack continua separada.
- Cada alvo recebe o rank efetivo total R+N para a CD de Weaken e o seu máximo de perda de PP.
- SessionState/Weaken/condições e Aid entram uma vez no check e no limite de N. Aid `next-applicable-check` é consumido na ordem dos alvos selecionados.

### Enfraquecer Split

- O check compartilhado usa os modifiers server-derived do primeiro alvo na ordem enviada, incluindo Aid aplicável; a mesma rolagem/modifier set é comparada com cada defesa.
- Ataque Poderoso compõe o orçamento total R+N uma vez antes de Split. As parcelas devem ser inteiras positivas e somar exatamente R+N; não se adiciona N a cada parcela.
- Cada parcela determina a CD e o máximo de PP que Weaken pode retirar daquele alvo.
- A escolha do contexto do primeiro alvo e a composição R+N são decisões do produto; as páginas do Handbook tratam os mecanismos separadamente.

## Invariantes de autoridade e estado

- Cliente pode enviar apenas N, alvos e, em Split, parcelas positivas; nunca modifiers de ataque, bônus, rank efetivo, vantagem, CD, PP perdidos ou postura persistente.
- Poder, vantagens, habilidade, condições, Weaken, Aid, fichas e defesas são carregados/derivados no servidor. O executor genérico recebe modifiers por alvo construídos internamente.
- O cap usa o contexto real do check, antes do redutor independente de Multiattack.
- N positivo declara a postura turn-scoped existente. N omitido reutiliza postura ativa; conflito/reset ou valor indisponível é rejeitado antes de rolar, consumir ação/Aid ou persistir.
- Requests Split com postura N ativa precisam alocar R+N. A implementação não infere onde colocar ranks ausentes de um cliente antigo: rejeita allocation inconsistente sem mutação.
- Enfraquecer mantém PP brutos e a projeção de habilidade já escolhida; nenhuma ficha é alterada. Sem migração ou novo campo persistido.

## Fronteiras

Inclui somente os perfis instantâneos/ação padrão de Enfraquecer já aceitos nos caminhos Multiattack multi-alvo e Split, em UI, repositório local e API autenticada. Não inclui Aflição, Área, Homing, Progressiva, Concentração, Efeito Secundário, Reação, combate em equipe ou novas combinações de modifiers.

## Evidência POLIS

- Baseline: commit `345a78ce92811b3bed0a9ca47649496ef6ea6157`, tree `747985fee7779962203c472546a0f9d20760e207`.
- Contrato travado v6 v3 SHA-256 `34bb266fba1350e3b3d1f5aa7bb1a1459291287dad049c53ec9bb75b5a7b9881`.
- Plano v3 SHA-256 `f41a512b212b2330256aad80656599e41390abc5eb62ff32f36b52cf244fdd75`.
- Captura RED v10 em worktree limpo do baseline usando o mesmo contrato/escopo v3: `proofs/regression-v10.patch`, SHA-256 `8b6edc290d160bd5bee3bfc282c4da2e38583110affa4e354870cacda22a1a02`, 7 arquivos de teste, status PASS. As capturas v9–v2 e inicial permanecem preservadas; v10 acrescenta oráculos UI para N=0 e limite de alvos Split pelo rank efetivo.
- Pacote e commit final serão reportados junto com os resultados das gates realmente executadas; nenhum push está autorizado por este documento.
