# Concentração em Aflição — Especificação

## Objetivo

Fechar o gap do extra específico `concentracao-aflicao` no fluxo de ataque
unitário, preservando um vínculo de manutenção serializável e reproduzível.

## Autoridade normativa

- PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
  p. 149: uma Aflição de Concentração, depois de acertar, exige uma ação
  padrão por turno para manutenção; enquanto mantida, o alvo faz novo
  salvamento, sem novo teste de ataque.
- A mesma página define que o alvo remove graus 1 e 2 com salvamento e que o
  terceiro grau exige recuperação externa. A implementação trata a transição
  para grau 3 como fim da manutenção automática, preservando a recuperação
  externa já existente.

## Evidência do código atual

- `executePowerAttackWithAffliction` resolve o ataque e o salvamento inicial,
  mas não retorna vínculo de concentração.
- `executeConcentrationPowerWeaken` e
  `executePowerNullifyConcentrationMaintenance` são precedentes de contratos
  explícitos; não existe scheduler geral de efeitos ativos.
- `concentracao-aflicao` já está no catálogo de extras com custo `+1` por
  graduação; o id é específico porque `concentracao` genérico é uma falha de
  duração com semântica e custo diferentes.

## Contrato

### Token inicial

`PowerConcentrationAffliction` contém:

- cena, ator, alvo, poder e efeito;
- graduação efetiva capturada no acerto;
- prefixo das instâncias de condição;
- modificadores do salvamento e snapshot opcional do personagem-alvo;
- chave do turno mantido e próxima chave esperada.

O token só é criado após hit e falha do salvamento inicial em grau 1 ou 2.
Miss, resistência bem-sucedida e grau 3 não criam token.

### Manutenção

`executePowerAfflictionConcentrationMaintenance(encounter, session, token,
roller?)`:

1. valida o token, cena, participante ativo e próxima chave de turno;
2. confirma a condição da Aflição ainda ativa e abaixo do terceiro grau;
3. resolve um salvamento com a CD da graduação capturada, sem ataque;
4. consome exatamente uma ação padrão do ator;
5. em sucesso, remove as condições da fonte e retorna `concentration: null`;
6. em falha, aplica o grau normal (respeitando Cumulativo), atualiza a chave
   de manutenção e mantém o token apenas se o grau resultante for menor que 3.

O executor não agenda novos eventos no `EncounterState`; o chamador mantém o
token retornado, como nos contratos explícitos de Nulificar e Enfraquecer.

## Invariantes

- Nenhum teste de ataque ocorre na manutenção.
- Falha de preflight não chama o roller nem consome ação.
- O estado de entrada de encontro e sessão permanece imutável.
- Tokens de outra cena, turno vencido, alvo sem condição ou grau 3 são
  rejeitados antes da rolagem.
- `Progressive`, `Multiattack`, `Split`, `Homing`, `Reaction`, storage remoto,
  replay e UI ficam fora desta fatia; combinações não suportadas continuam
  explicitamente rejeitadas nos compositores existentes.

## Critérios de aceite

- Catálogo específico continua exposto e validado.
- Ataque unitário publica token para grau 1–2 e não publica nos casos
  excluídos.
- Manutenção cobre sucesso, falha no mesmo grau, elevação de grau, terceiro
  grau, ação/roller, bônus temporário e snapshot de graduação.
- Barrel público exporta o executor e seus tipos.
- Suíte focada, regressão, typecheck, lint, Prettier, build e diff check são
  executados antes da publicação.

## Decisões e limites

O livro não define uma política de persistência remota, reconciliação ou
serialização do personagem usado no cálculo do salvamento. O token usa o
mesmo modelo serializável de `Power` e `CharacterSavingThrowModifierRequest`
já aceito pelos executores atuais; a integração externa e autorização ficam
para uma fatia própria.
