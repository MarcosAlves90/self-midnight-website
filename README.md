# MidNight Blue — The Mental World (Year 1)

Web RPG system for **The Mental World** campaigns, focused on character management, cloud-persisted data, and an immersive experience. The app combines **Next.js App Router**, **Firebase**, and **Cloudinary** to offer modern flows for authentication, storage, and media.

## Overview

The project offers a digital hub for campaigns in the _MidNight Blue_ universe, including access pages (login/signup), dashboard, and game modules (character sheets, status, gallery, shop, and notes). Data persistence is handled via Firestore, with image uploads stored in Cloudinary.

## Key Features

- Firebase authentication (client-side)
- Data persistence with Firestore
- Image upload and management via Cloudinary
- Dashboard with campaign and status modules
- Modern UI with Radix UI + Tailwind CSS

## Rules reference

- [Enhanced Trait, Reduced Trait, and Limited (Portuguese)](public/rules/enhanced-trait.md)

## Tabletop rollout

**Mesas** is the only playable tabletop workspace. Old campaign and encounter
dashboard links redirect to the table selector. Records without the tabletop
flag are retained in storage but are not listed or playable from Mesas; opening
their ID is treated the same as opening an unavailable table. This rollout
does not migrate or delete stored records. The global selector remains the
place to create, clone, and delete canonical tables.

## Stack

- **Next.js 16** (App Router) + **React 19**
- **TypeScript**
- **Tailwind CSS 4** + **Radix UI**
- **Firebase** (Auth/Firestore) + **Firebase Admin** (optional)
- **Cloudinary** (uploads and media URLs)
- **ESLint**, **Prettier**, and **Knip**

## Folder Structure (summary)

- `src/app`: routes and pages (App Router)
- `src/components`: reusable UI and pages
- `src/contexts`: providers and global state
- `src/hooks`: custom domain hooks
- `src/services`: services and repositories
- `src/lib`: integrations (Firebase, Cloudinary, utils)
- `src/scripts`: utility scripts (Admin)
- `firebase`: Firebase configuration (rules, indexes, hosting)

## Requirements

- Node.js LTS
- Firebase account (configured project)
- Cloudinary account (for image uploads)

## Environment Setup

Create a `.env.local` file (see the template in `.env.local.example`) and fill in the variables:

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

> Tip: only use `NEXT_PUBLIC_` for variables that can be exposed publicly in the browser.

## How to Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

## Useful Scripts

- `npm run dev` — development server (Turbopack)
- `npm run build` — production build
- `npm run start` — run production build
- `npm run lint` — linting (TypeScript/ESLint)
- `npm run format` — formatting with Prettier
- `npm run knip` — unused dependency/file analysis

## Administration Script (Firebase Admin)

To promote a user to administrator, use the script:

```bash
npx tsx src/scripts/set-admin.ts <UID_DO_USUARIO>
```

The script requires the variables `FIREBASE_PRIVATE_KEY`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PROJECT_ID` to be configured.

## Notes

- Firebase Admin is optional and is only initialized when the variables are present.
- Cloudinary is required for avatar and character image uploads.
- Firebase CLI settings are located in `firebase/` (run `firebase` from that folder).
