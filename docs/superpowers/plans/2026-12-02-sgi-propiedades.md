# SGI Propiedades Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la webapp MVP SGI (React + Express + PostgreSQL) para gestionar propiedades de iglesia, inquilinos, pagos, gastos, documentos, dashboard y usuarios Admin/Operador.

**Architecture:** Monorepo npm workspaces: `apps/api` (Express + Prisma + JWT + uploads locales) y `apps/web` (Vite + React + Tailwind). **SQLite** local (`apps/api/prisma/dev.db`). Docker Postgres queda opcional/futuro. Spec: `docs/superpowers/specs/2026-12-02-sgi-propiedades-design.md`.

**Tech Stack:** Node 20+, TypeScript, Express, Prisma, SQLite, Zod, bcrypt, jsonwebtoken, multer, Vite, React 18+, React Router, Tailwind CSS, React Hook Form, lucide-react, framer-motion, vitest/supertest (API).

## Global Constraints

- Alcance MVP opción C: sin UI de IPC/recibos/IA; schema puede incluir `adjustmentFrequencyMonths` y `nextAdjustmentDate` en Lease.
- **SQLite** + archivos en disco local (`apps/api/uploads`). `DATABASE_URL="file:./dev.db"` (relativo a `apps/api/prisma`).
- Roles: `ADMIN` | `OPERATOR`; ≤3 usuarios.
- UI: institucional, linda y fluida; tipografía no genérica; sin púrpura/cream-terracota/newspaper defaults.
- Nombres de variables/funciones en inglés; comentarios solo si hacen falta (en español).
- Commits locales OK durante SDD; never push sin pedir a Cris.
- Windows + PowerShell; npm.
- Spec de verdad: `docs/superpowers/specs/2026-12-02-sgi-propiedades-design.md`.
- **Amend Task 1 note:** `docker-compose.yml` puede permanecer como artefacto futuro; el runtime activo es SQLite (no requiere Docker).

## File map (crear)

```
package.json                          # workspaces
docker-compose.yml
.env.example
README.md
apps/api/package.json
apps/api/tsconfig.json
apps/api/src/index.ts
apps/api/src/app.ts
apps/api/src/env.ts
apps/api/src/lib/prisma.ts
apps/api/src/lib/password.ts
apps/api/src/lib/jwt.ts
apps/api/src/middleware/auth.ts
apps/api/src/middleware/error.ts
apps/api/src/routes/auth.ts
apps/api/src/routes/properties.ts
apps/api/src/routes/leases.ts
apps/api/src/routes/payments.ts
apps/api/src/routes/expenses.ts
apps/api/src/routes/documents.ts
apps/api/src/routes/search.ts
apps/api/src/routes/dashboard.ts
apps/api/src/routes/users.ts
apps/api/prisma/schema.prisma
apps/api/prisma/seed.ts
apps/api/tests/auth.test.ts
apps/api/tests/properties.test.ts
apps/api/tests/payments.test.ts
apps/api/tests/setup.ts
apps/web/package.json
apps/web/vite.config.ts
apps/web/tailwind.config.js
apps/web/index.html
apps/web/src/main.tsx
apps/web/src/App.tsx
apps/web/src/index.css
apps/web/src/lib/api.ts
apps/web/src/lib/auth.tsx
apps/web/src/components/...
apps/web/src/pages/...
```

---

### Task 1: Scaffold monorepo + Postgres

**Files:**
- Create: `package.json`, `docker-compose.yml`, `.env.example`, `.gitignore`, `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/web/package.json` (placeholder mínimo)

**Interfaces:**
- Produces: workspaces `apps/*`; (histórico) docker-compose opcional; **runtime actual = SQLite** (ver Global Constraints)

- [ ] **Step 1: Root package.json y gitignore**

```json
{
  "name": "system-propiedades",
  "private": true,
  "workspaces": ["apps/*"],
  "scripts": {
    "dev": "npm run dev --workspaces --if-present",
    "dev:api": "npm run dev -w apps/api",
    "dev:web": "npm run dev -w apps/web",
    "test": "npm run test -w apps/api",
    "db:up": "docker compose up -d",
    "db:down": "docker compose down"
  }
}
```

`.gitignore`: `node_modules`, `dist`, `.env`, `apps/api/uploads/*`, `!apps/api/uploads/.gitkeep`, `coverage`

- [ ] **Step 2: docker-compose.yml**

```yaml
services:
  db:
    image: postgres:16-alpine
    ports: ["5432:5432"]
    environment:
      POSTGRES_USER: sgi
      POSTGRES_PASSWORD: sgi
      POSTGRES_DB: sgi_propiedades
    volumes:
      - sgi_pg:/var/lib/postgresql/data
volumes:
  sgi_pg:
```

- [ ] **Step 3: .env.example**

```
DATABASE_URL="file:./dev.db"
JWT_SECRET=change-me-in-production
PORT=4000
UPLOAD_DIR=uploads
WEB_ORIGIN=http://localhost:5173
```

Copiar a `apps/api/.env` con los mismos valores. (Post-decisión: SQLite; no hace falta `docker compose up`.)

- [ ] **Step 4: DB**

SQLite se crea al migrar en Task 2. `docker compose` es opcional/futuro.

- [ ] **Step 5: Commit solo si Cris lo pide** — no commitear automáticamente.

---

### Task 2: Prisma schema + seed

**Files:**
- Create: `apps/api/prisma/schema.prisma`, `apps/api/prisma/seed.ts`, `apps/api/src/lib/prisma.ts`, `apps/api/package.json` (deps), `apps/api/uploads/.gitkeep`

**Interfaces:**
- Produces: models `User`, `Property`, `Occupant`, `Lease`, `LeaseOccupant`, `Payment`, `Expense`, `Document`; enums según spec; seed admin `admin` / `admin123` (documentar cambio)

- [ ] **Step 1: package.json API con scripts**

Deps: `express`, `cors`, `bcryptjs`, `jsonwebtoken`, `zod`, `multer`, `@prisma/client`, `dotenv`  
DevDeps: `typescript`, `tsx`, `prisma`, `vitest`, `supertest`, `@types/*`  

Scripts: `"dev": "tsx watch src/index.ts"`, `"test": "vitest run"`, `"db:migrate": "prisma migrate dev"`, `"db:seed": "tsx prisma/seed.ts"`

- [ ] **Step 2: schema.prisma (completo)**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

enum Role { ADMIN OPERATOR }
enum PropertyType { TEMPLE PASTORAL_HOUSE RENTAL OTHER }
enum PropertyStatus { ACTIVE INACTIVE DECOMMISSIONED }
enum LeaseKind { RENTAL COMODATO OWN_USE }
enum LeaseStatus { ACTIVE ENDED CANCELLED }
enum DocumentCategory { PHOTO PLAN CONTRACT OTHER }

model User {
  id           String   @id @default(cuid())
  username     String   @unique
  email        String?  @unique
  passwordHash String
  role         Role
  name         String
  active       Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  payments     Payment[] @relation("PaymentCreator")
  expenses     Expense[] @relation("ExpenseCreator")
  documents    Document[] @relation("DocumentUploader")
}

model Property {
  id        String         @id @default(cuid())
  name      String
  type      PropertyType
  status    PropertyStatus @default(ACTIVE)
  address   String
  locality  String
  province  String
  notes     String?
  deletedAt DateTime?
  createdAt DateTime       @default(now())
  updatedAt DateTime       @updatedAt
  leases    Lease[]
  payments  Payment[]
  expenses  Expense[]
  documents Document[]
}

model Occupant {
  id         String   @id @default(cuid())
  fullName   String
  documentId String?
  phone      String?
  email      String?
  notes      String?
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  leases     LeaseOccupant[]
}

model Lease {
  id                         String      @id @default(cuid())
  propertyId                 String
  property                   Property    @relation(fields: [propertyId], references: [id])
  kind                       LeaseKind
  startDate                  DateTime
  endDate                    DateTime?
  monthlyAmount              Decimal     @default(0)
  paymentDueDay              Int         @default(10)
  status                     LeaseStatus @default(ACTIVE)
  notes                      String?
  adjustmentFrequencyMonths  Int?
  nextAdjustmentDate         DateTime?
  createdAt                  DateTime    @default(now())
  updatedAt                  DateTime    @updatedAt
  occupants                  LeaseOccupant[]
  payments                   Payment[]

  @@index([propertyId, status])
}

model LeaseOccupant {
  leaseId    String
  occupantId String
  lease      Lease    @relation(fields: [leaseId], references: [id], onDelete: Cascade)
  occupant   Occupant @relation(fields: [occupantId], references: [id], onDelete: Cascade)
  @@id([leaseId, occupantId])
}

model Payment {
  id            String   @id @default(cuid())
  leaseId       String
  propertyId    String
  period        String
  paidAt        DateTime
  baseAmount    Decimal
  penaltyAmount Decimal  @default(0)
  method        String?
  notes         String?
  createdById   String?
  createdAt     DateTime @default(now())
  lease         Lease    @relation(fields: [leaseId], references: [id])
  property      Property @relation(fields: [propertyId], references: [id])
  createdBy     User?    @relation("PaymentCreator", fields: [createdById], references: [id])

  @@unique([leaseId, period])
}

model Expense {
  id          String   @id @default(cuid())
  propertyId  String
  spentAt     DateTime
  category    String
  amount      Decimal
  notes       String?
  createdById String?
  createdAt   DateTime @default(now())
  property    Property @relation(fields: [propertyId], references: [id])
  createdBy   User?    @relation("ExpenseCreator", fields: [createdById], references: [id])
}

model Document {
  id           String           @id @default(cuid())
  propertyId   String
  originalName String
  storagePath  String
  mimeType     String
  sizeBytes    Int
  category     DocumentCategory @default(OTHER)
  uploadedById String?
  createdAt    DateTime         @default(now())
  property     Property         @relation(fields: [propertyId], references: [id])
  uploadedBy   User?            @relation("DocumentUploader", fields: [uploadedById], references: [id])
}
```

- [ ] **Step 3: migrate + seed**

Seed crea admin:

```ts
// prisma/seed.ts
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("admin123", 10);
  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      name: "Administrador",
      role: Role.ADMIN,
      passwordHash,
    },
  });
}

main().finally(() => prisma.$disconnect());
```

Run:  
`cd apps/api; npx prisma migrate dev --name init; npx tsx prisma/seed.ts`  
Expected: migration applied, admin created

---

### Task 3: Express app skeleton + auth API (TDD)

**Files:**
- Create: `apps/api/src/app.ts`, `apps/api/src/index.ts`, `apps/api/src/env.ts`, `apps/api/src/lib/password.ts`, `apps/api/src/lib/jwt.ts`, `apps/api/src/middleware/auth.ts`, `apps/api/src/middleware/error.ts`, `apps/api/src/routes/auth.ts`, `apps/api/tests/setup.ts`, `apps/api/tests/auth.test.ts`, `apps/api/vitest.config.ts`

**Interfaces:**
- Produces: `createApp()` → Express; `POST /auth/login` `{ username, password }` → `{ token, user }`; `GET /auth/me` Bearer; `requireAuth`, `requireRole(...roles)`

- [ ] **Step 1: Write failing auth tests**

```ts
// tests/auth.test.ts
import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();

describe("auth", () => {
  it("logs in with seed admin", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ username: "admin", password: "admin123" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe("ADMIN");
  });

  it("rejects bad password", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ username: "admin", password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("returns me with token", async () => {
    const login = await request(app)
      .post("/auth/login")
      .send({ username: "admin", password: "admin123" });
    const res = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${login.body.token}`);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe("admin");
  });
});
```

- [ ] **Step 2: Run tests — expect FAIL**

Run: `npm run test -w apps/api`  
Expected: fail (app/modules missing)

- [ ] **Step 3: Implement env, password, jwt, middleware, auth routes, createApp**

`createApp()` monta `cors({ origin: WEB_ORIGIN })`, `express.json()`, rutas `/auth`, error handler.

Login: buscar user active, `bcrypt.compare`, firmar JWT `{ sub: user.id, role }` con `JWT_SECRET`, expiración `7d`.

`requireAuth`: lee Bearer, verifica JWT, carga user, adjunta `req.user`.  
`requireRole("ADMIN")`: 403 si no match.

- [ ] **Step 4: Run tests — expect PASS**

Run: `npm run test -w apps/api`  
Expected: auth tests PASS (DB seed debe existir)

---

### Task 4: Properties API (TDD)

**Files:**
- Create: `apps/api/src/routes/properties.ts`, `apps/api/tests/properties.test.ts`
- Modify: `apps/api/src/app.ts` (mount `/properties`)

**Interfaces:**
- Consumes: `requireAuth`, `requireRole`
- Produces:  
  - `GET /properties` — excluye `deletedAt != null` por defecto  
  - `POST /properties` body Zod  
  - `GET /properties/:id` con leases/payments/expenses/documents recientes  
  - `PATCH /properties/:id`  
  - `DELETE /properties/:id` — soft-delete; **solo ADMIN**

- [ ] **Step 1: Failing tests** — create property as admin; list; soft-delete forbidden for operator (crear user OPERATOR en test o seed helper); get by id

- [ ] **Step 2: Implement route + Zod schemas** (`name`, `type`, `address`, `locality`, `province`, `status?`, `notes?`)

- [ ] **Step 3: Tests PASS**

---

### Task 5: Leases + Occupants API

**Files:**
- Create: `apps/api/src/routes/leases.ts` (incluye occupants attach)
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Produces:  
  - `POST /leases` — si `status=ACTIVE`, rechazar 409 si ya hay ACTIVE en esa property  
  - `PATCH /leases/:id`  
  - `POST /leases/:id/occupants` `{ fullName, documentId?, phone?, email? }` crea Occupant + LeaseOccupant  
  - `GET /leases?propertyId=`

- [ ] **Step 1: Test** — second ACTIVE lease on same property → 409

- [ ] **Step 2: Implement + PASS

---

### Task 6: Payments + Expenses API

**Files:**
- Create: `apps/api/src/routes/payments.ts`, `apps/api/src/routes/expenses.ts`, `apps/api/tests/payments.test.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Produces: CRUD payments/expenses; `POST /payments` unique `(leaseId, period)` → 409 on duplicate; `createdById` from `req.user`

- [ ] **Step 1: Test duplicate period → 409**

- [ ] **Step 2: Implement + PASS**

---

### Task 7: Documents upload API

**Files:**
- Create: `apps/api/src/routes/documents.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Produces: `POST /documents` multipart fields `propertyId`, `category`, file `file`; store under `UPLOAD_DIR/<propertyId>/<uuid>-<safeName>`; `GET /documents?propertyId=`; `DELETE /documents/:id` (ADMIN o uploader; según spec Operator puede borrar docs); static/authenticated download `GET /documents/:id/file`

- [ ] **Step 1: Test** upload pdf/png accepted; exe rejected; max 10MB enforced via multer limits

- [ ] **Step 2: Implement + PASS**

---

### Task 8: Search + Dashboard API

**Files:**
- Create: `apps/api/src/routes/search.ts`, `apps/api/src/routes/dashboard.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Produces:  
  - `GET /search?q=` — properties (name/address/locality) + occupants (fullName/documentId), limit 20  
  - `GET /dashboard?month=YYYY-MM` (default current):  
    - `activeProperties` count  
    - `expectedIncome` sum monthlyAmount ACTIVE RENTAL leases  
    - `collected` sum payments in month  
    - `pending` list ACTIVE RENTAL without payment for that period  
    - `upcomingLeaseEnds` next 90 days  
    - `recentExpenses` last 5

- [ ] **Step 1: Tests** with seeded property+lease+payment fixture

- [ ] **Step 2: Implement + PASS**

---

### Task 9: Users API (Admin only)

**Files:**
- Create: `apps/api/src/routes/users.ts`
- Modify: `apps/api/src/app.ts`, `apps/api/tests/auth.test.ts` (o `users.test.ts`)

**Interfaces:**
- Produces: `GET/POST/PATCH /users` con `requireRole("ADMIN")`; create hashea password; no permitir borrar último ADMIN

- [ ] **Step 1: Test** operator → 403 on GET /users; admin creates OPERATOR

- [ ] **Step 2: Implement + PASS**

---

### Task 10: Web scaffold + auth UI

**Files:**
- Create: Vite React TS app en `apps/web` (Tailwind, React Router, framer-motion, lucide-react, RHF, zod)
- Create: `apps/web/src/lib/api.ts`, `apps/web/src/lib/auth.tsx`, `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/App.tsx`, `apps/web/src/index.css`

**Interfaces:**
- Consumes: `POST /auth/login`, `GET /auth/me`
- Produces: `AuthProvider` con `user`, `token`, `login`, `logout`; `apiFetch(path, options)` adjunta Bearer; redirect a `/login` si 401

- [ ] **Step 1: Scaffold Vite** en `apps/web`, proxy `/api` → `http://localhost:4000` **o** `VITE_API_URL=http://localhost:4000`

- [ ] **Step 2: Design tokens en CSS** — navy/slate, tipografía (ej. `"Source Serif 4"` + `"DM Sans"` vía Google Fonts), gradiente de fondo sutil

- [ ] **Step 3: Login page** — form usuario/password, motion entrada, error visible; al éxito navegar `/`

- [ ] **Step 4: Manual smoke** — `npm run dev:api` + `npm run dev:web`; login admin/admin123 OK

---

### Task 11: App shell + Dashboard page

**Files:**
- Create: `apps/web/src/components/AppShell.tsx`, `apps/web/src/components/SearchBar.tsx`, `apps/web/src/pages/DashboardPage.tsx`

**Interfaces:**
- Consumes: `GET /dashboard`, `GET /search?q=`

- [ ] **Step 1: Shell** — sidebar (Resumen, Propiedades, Pagos, Gastos, Usuarios si ADMIN), header con búsqueda debounced, logout, animación layout

- [ ] **Step 2: Dashboard** — KPI cards, pendientes de cobro con CTA, próximos vencimientos; skeletons al cargar

- [ ] **Step 3: Manual verify** con datos seed/manual de API

---

### Task 12: Properties UI (list + detail tabs)

**Files:**
- Create: `apps/web/src/pages/PropertiesPage.tsx`, `apps/web/src/pages/PropertyDetailPage.tsx`, forms/modals components

**Interfaces:**
- Consumes: properties/leases/occupants/payments/expenses/documents endpoints

- [ ] **Step 1: Listado** + alta propiedad (modal/drawer fluido)

- [ ] **Step 2: Ficha** tabs: Datos | Contrato | Pagos | Gastos | Documentos

- [ ] **Step 3: Upload documentos** en tab Documentos; preview imágenes / link PDF

- [ ] **Step 4: Manual smoke** CRUD + upload

---

### Task 13: Payments + Expenses pages

**Files:**
- Create: `apps/web/src/pages/PaymentsPage.tsx`, `apps/web/src/pages/ExpensesPage.tsx`

- [ ] **Step 1: Pagos** — filtros propiedad/período; alta pago; mostrar 409 amigable si período duplicado

- [ ] **Step 2: Gastos** — listado + alta por propiedad/categoría

- [ ] **Step 3: Manual smoke**

---

### Task 14: Users page (Admin)

**Files:**
- Create: `apps/web/src/pages/UsersPage.tsx`

- [ ] **Step 1: Listar/crear/editar usuarios**; ocultar nav si OPERATOR; si OPERATOR navega `/users` → redirect

- [ ] **Step 2: Manual** — crear operador, login operador, verificar 403 UI

---

### Task 15: Polish UI + README

**Files:**
- Modify: CSS/components transitions, empty states, toasts
- Create: `README.md`

- [ ] **Step 1: Polish** — page transitions (framer-motion), hover states, focus rings, empty states útiles, toast de éxito/error

- [ ] **Step 2: README** — requisitos Docker/Node, `npm install`, `npm run db:up`, migrate, seed, `dev:api`/`dev:web`, credenciales admin temporales, checklist manual de verificación, nota de hosting VPS futuro

- [ ] **Step 3: Run full API tests**

Run: `npm run test -w apps/api`  
Expected: all PASS

- [ ] **Step 4: Checklist manual completo** según README

---

## Spec coverage check

| Spec requirement | Task |
|------------------|------|
| Auth JWT + roles | 3, 9, 10, 14 |
| Dashboard KPIs | 8, 11 |
| Search | 8, 11 |
| Properties soft-delete | 4, 12 |
| Leases + occupants | 5, 12 |
| Payments unique period | 6, 13 |
| Expenses | 6, 13 |
| Documents local upload | 7, 12 |
| Users admin | 9, 14 |
| Lease IPC stub fields | 2 |
| UI linda/fluida | 10–15 |
| SQLite local | 2 (compose opcional Task 1) |
| Low-cost path | README Task 15 |

## Execution handoff

Plan guardado en `docs/superpowers/plans/2026-12-02-sgi-propiedades.md`.

**Opciones de ejecución:**

1. **Subagent-Driven (recomendado)** — un subagente por task, review entre tasks  
2. **Inline Execution** — ejecutar en esta sesión con checkpoints  

¿Cuál preferís?
