# Plano: fronteira de papel para autorização de quebra Homing

## Fatia

Adicionar uma fronteira de aplicação agnóstica de runtime que converta um
principal com roles confiáveis em `HomingLockBreakAuthorization`, concedendo
somente o papel explícito de observador Homing e deixando a integração do claim
remoto para um adapter posterior.

## TDD

1. RED: testar role explícito, ausência de role (incluindo `admin`) e entradas
   inválidas/imutabilidade.
2. GREEN: implementar `createHomingLockBreakAuthorization` em
   `encounter-state/application` com validação de principal.
3. GREEN: exportar a função, o role e o tipo pelo boundary público de
   `encounter-state`.
4. REFACTOR: verificar que não há import de Firebase nem fallback de privilégio
   de plataforma.

## Validação

- teste novo focado da aplicação e testes de `encounter-state`;
- `npm run type`, `npm run lint`, Prettier, build e `git diff --check`;
- `npm test` antes de publicar;
- confirmar publicação apenas em `origin/release/general`, preservando
  `origin/main`.
