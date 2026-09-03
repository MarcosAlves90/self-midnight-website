# Design — Retentativa de Cura com Esforço Extra

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** motor de domínio (`power-uses`, `combat-actions`, `session-state`)

## Contexto

O livro de Mutantes & Malfeitores 3ª edição estabelece que uma falha no teste
de Cura exige esperar um minuto ou gastar Esforço Extra para tentar novamente.
O motor já registra a utilização de Cura por turno e já possui o estado de
Esforço Extra, mas não oferece uma operação que conecte a falha anterior à
retentativa autorizada.

## Decisão

Adicionar `executePowerCureRetry` como operação explícita. Ela:

1. recebe o resultado da tentativa anterior e a nova solicitação de Cura;
2. exige que a tentativa anterior tenha falhado, pertença ao mesmo ator/alvo/
   poder e esteja no turno atual;
3. consome Esforço Extra com o benefício específico `cure-retry`;
4. permite a segunda Cura no mesmo turno somente por essa operação;
5. consome a ação declarada na nova solicitação e resolve o mesmo efeito.

A nova operação não inventa duração real nem habilita retentativa fora do turno
atual. Esperar um minuto exigirá posteriormente um relógio de jogo/histórico.

## Invariantes

- Entradas permanecem imutáveis.
- Falhas de validação e falta de ação não retornam consumo parcial.
- Uma nova retentativa com Esforço Extra no mesmo turno é rejeitada pelo ledger
  de Esforço Extra antes da rolagem.
- Sem uma falha anterior comprovada no resultado recebido, Esforço Extra não é
  consumido.
- A Cura normal continua sujeita a uma utilização por turno.
- O marcador de Cura da primeira tentativa é reutilizado; a retentativa não
  apaga nem substitui o histórico mínimo do turno.

## Fora de escopo

- Passagem de tempo de um minuto.
- Histórico append-only, persistência, sincronização, autorização de UI e
  replay distribuído.
- Área, À Distância, Empático, Persistente e demais extras de Cura.
