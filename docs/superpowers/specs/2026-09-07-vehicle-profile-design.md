# Design: ficha reduzida de veículo

## Contexto

O contrato de Equipment agora carrega perfis de arma e armadura, mas o motor
ainda não representa veículos. O PDF inglês define para eles `Size`,
`Strength`, `Speed`, `Defense` e `Toughness`; tamanho fornece valores-base e
cada característica pode receber pontos adicionais (Cap. 7, pp. 221–222).
Modos de movimento usam efeitos apropriados e podem ter Alternate Effects.

## Decisão

Adicionar `profile.kind: "vehicle"` ao perfil operacional de um asset
`equipment`, com:

- `size`: `medium`, `large`, `huge`, `gargantuan`, `colossal` ou `awesome`;
- `strength`, `defense` e `toughness`: valores explícitos, nunca inferidos no
  consumo;
- `speed`: uma lista de modos (`ground`, `water`, `air`, `space`, `special`),
  cada um com `effectId` textual e `rank` não negativo;
- `features`: nomes opcionais, únicos e não vazios.

O domínio expõe a tabela de bases por tamanho para validação e consultas
futuras, mas não calcula custo, movimento efetivo ou ataques.

## Invariantes

- Profile é opcional e continua proibido em Device.
- Deve existir ao menos um modo de `speed`, sem duplicar `mode`.
- Os valores explícitos não podem ficar abaixo da base do tamanho; Defense pode
  comprar o redutor de tamanho e subir a partir da base.
- Features são textos únicos; effectId é referência textual e não valida um
  catálogo de efeitos.

## Fora de escopo

- Perseguições, testes de Vehicles, iniciativa, controle e passageiros.
- Dano, Toughness resistance, armas, poderes, custo e Alternate Equipment.
- UI, sessão, journal, Firebase, quartéis-generais e construtos.

## Fonte primária

- PDF inglês, Cap. 7, p. 221: traços e custo dos veículos.
- PDF inglês, Cap. 7, p. 222: categorias de tamanho e valores-base de
  Strength, Toughness e Defense.
- PDF inglês, Cap. 7, pp. 223–225: exemplos de veículos por ambiente e modos.
