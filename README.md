# MidNight Blue — The Mental World (Ano 1)

Sistema web de RPG para campanhas de **The Mental World**, com foco em gestão de personagens, dados persistidos na nuvem e experiência imersiva. O app combina **Next.js App Router**, **Firebase** e **Cloudinary** para oferecer fluxos modernos de autenticação, armazenamento e mídia.

## Visão geral

O projeto oferece um hub digital para campanhas do universo *MidNight Blue*, incluindo páginas de acesso (login/cadastro), dashboard e módulos de jogo (fichas, status, galeria, loja e notas). A persistência dos dados é feita via Firestore, com uploads de imagens no Cloudinary.

## Principais recursos

- Autenticação com Firebase (client-side)
- Persistência de dados com Firestore
- Upload e gerenciamento de imagens via Cloudinary
- Dashboard com módulos de campanha e status
- UI moderna com Radix UI + Tailwind CSS

## Stack

- **Next.js 16** (App Router) + **React 19**
- **TypeScript**
- **Tailwind CSS 4** + **Radix UI**
- **Firebase** (Auth/Firestore) + **Firebase Admin** (opcional)
- **Cloudinary** (uploads e URLs de mídia)
- **ESLint**, **Prettier** e **Knip**

## Estrutura de pastas (resumo)

- `src/app`: rotas e páginas (App Router)
- `src/components`: UI e páginas reutilizáveis
- `src/contexts`: providers e estado global
- `src/hooks`: hooks customizados de domínio
- `src/services`: serviços e repositórios
- `src/lib`: integrações (Firebase, Cloudinary, utils)
- `src/scripts`: scripts utilitários (Admin)
- `firebase`: configurações do Firebase (rules, indexes, hosting)

## Requisitos

- Node.js LTS
- Conta no Firebase (projeto configurado)
- Conta no Cloudinary (para uploads de imagem)

## Configuração de ambiente

Crie um arquivo `.env.local` (veja o modelo em `.env.local.example`) e preencha as variáveis:

```env
# Firebase (Client SDK)
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=

# Firebase Admin SDK (opcional, server)
FIREBASE_PRIVATE_KEY=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PROJECT_ID=

# Cloudinary
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_UPLOAD_PRESET=
```

> Dica: use `NEXT_PUBLIC_` apenas para variáveis que podem ficar públicas no navegador.

## Como rodar

```bash
npm install
npm run dev
```

Abra `http://localhost:3000` no navegador.

## Scripts úteis

- `npm run dev` — servidor de desenvolvimento (Turbopack)
- `npm run build` — build de produção
- `npm run start` — executar build de produção
- `npm run lint` — lint (TypeScript/ESLint)
- `npm run format` — formatação com Prettier
- `npm run knip` — análise de dependências/arquivos não usados

## Script de administração (Firebase Admin)

Para promover um usuário a administrador, use o script:

```bash
npx tsx src/scripts/set-admin.ts <UID_DO_USUARIO>
```

O script exige as variáveis `FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL` e `FIREBASE_PROJECT_ID` configuradas.

## Observações

- O Firebase Admin é opcional e só é inicializado quando as variáveis estiverem presentes.
- O Cloudinary é necessário para uploads de avatar e imagens de personagens.
- As configurações do Firebase CLI ficam em `firebase/` (execute o `firebase` a partir dessa pasta).
