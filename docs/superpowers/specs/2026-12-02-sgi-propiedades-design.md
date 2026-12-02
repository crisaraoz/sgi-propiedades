# SGI Propiedades — Design Spec

**Fecha:** 2026-12-02  
**Proyecto:** system-propiedades  
**Estado:** pendiente de aprobación del usuario

## 1. Contexto y objetivo

Sistema web para una iglesia que administra templos, casas pastorales y otros inmuebles (propios y alquilados). Debe permitir cargar y consultar propiedades, documentación (fotos, planos, archivos), gastos de mantenimiento, inquilinos/ocupantes, pagos de alquiler y un resumen operativo en el inicio, con búsqueda dinámica por inmueble o inquilino.

**Usuarios:** hasta ~3 personas.  
**Prioridad:** costo de producción bajo; primero desarrollo local, hosting después.  
**Referencia UX:** demo SGI en Google Sites (paridad funcional del MVP, no del monolito HTML).

## 2. Alcance MVP (opción C)

### Incluido
- Auth con roles **Administrador** y **Operador**
- Dashboard / resumen ejecutivo (KPIs, pendientes, vencimientos próximos)
- Búsqueda global (propiedad e inquilino/ocupante)
- CRUD de propiedades (tipos: templo, casa pastoral, alquiler, otro; soft-delete)
- Contratos / comodatos (lease) asociados a propiedad
- Ocupantes / inquilinos
- Pagos de alquiler por período
- Gastos de mantenimiento por propiedad
- Documentos y fotos (upload a disco local + metadata en DB)
- Gestión de usuarios (solo Admin)
- UI pulida, institucional y fluida (ver §7)

### Preparado para después (sin UI/lógica completa en v1)
- Aumentos por IPC (tabla/campos stub o migration comentada / entidad mínima sin pantallas)
- Recibos y conciliación (mismo criterio)

### Fuera de v1
- Lector IA de contratos
- Multi-iglesia / multi-tenant
- App móvil nativa
- Object storage cloud (S3/R2) — se puede migrar luego desde disco local

## 3. Stack y arquitectura

**Enfoque elegido:** monorepo Vite + React (SPA) + Express + Prisma + PostgreSQL.

```
Browser (React/Vite)
    → REST + JWT → Express API
                      → PostgreSQL
                      → uploads/ (disco local)
```

| Capa | Tecnología |
|------|------------|
| Web | React + TypeScript + Vite |
| API | Node.js + Express + TypeScript |
| ORM | Prisma |
| DB | SQLite (archivo local; suficiente para ≤3 usuarios; Postgres opcional a futuro) |
| Auth | JWT + bcrypt; roles ADMIN / OPERATOR |
| Archivos | Multipart → carpeta `uploads/` en el servidor |
| DX local | SQLite en `apps/api/prisma/dev.db`; workspaces npm; docker-compose Postgres queda opcional/futuro |

### Estructura de repo
```
system-propiedades/
  apps/web/
  apps/api/
  docs/superpowers/specs/
  docker-compose.yml
  package.json          # workspaces
  README.md
  .env.example
```

## 4. Modelo de datos

### User
- id, username, email (opcional), passwordHash, role (`ADMIN` | `OPERATOR`), name, active, createdAt, updatedAt

### Property
- id, name, type (`TEMPLE` | `PASTORAL_HOUSE` | `RENTAL` | `OTHER`), status (`ACTIVE` | `INACTIVE` | `DECOMMISSIONED`)
- address, locality, province, notes
- soft-delete: `deletedAt` nullable
- timestamps

### Occupant
- id, fullName, documentId (DNI/CUIT opcional), phone, email, notes
- timestamps  
Relación con leases vía tabla `LeaseOccupant` (una lease puede tener varios ocupantes).

### Lease
- id, propertyId, kind (`RENTAL` | `COMODATO` | `OWN_USE`)
- startDate, endDate (nullable), monthlyAmount, paymentDueDay
- status (`ACTIVE` | `ENDED` | `CANCELLED`)
- notes  
**Regla:** como máximo **un lease ACTIVE** por propiedad.

### Payment
- id, leaseId, propertyId (denormalizado para queries), period (`YYYY-MM`), paidAt, baseAmount, penaltyAmount, method, notes, createdById  
**Regla:** un período pagado por lease no se duplica (unique `leaseId + period`); ajustes vía edición.

### Expense
- id, propertyId, spentAt, category, amount, notes, createdById

### Document
- id, propertyId, originalName, storagePath, mimeType, sizeBytes, category (`PHOTO` | `PLAN` | `CONTRACT` | `OTHER`), uploadedById, createdAt

### Stubs post-MVP (schema mínimo, sin features)
- `IpcIndex` o campos en Lease para próxima fecha de ajuste / frecuencia (sin pantallas de cálculo)
- `Receipt` entidad vacía o migration diferida documentada en README — preferencia: **campos en Lease** (`adjustmentFrequencyMonths`, `nextAdjustmentDate`) ya útiles en ficha; tabla `Receipt` solo cuando se implemente

## 5. API REST

### Auth
- `POST /auth/login` → `{ token, user }`
- `GET /auth/me`

### Dominio
- `GET /dashboard` — KPIs del mes, pendientes de cobro, próximos vencimientos de contrato
- `GET /search?q=` — propiedades + ocupantes
- CRUD `/properties`, `GET /properties/:id` (detalle con leases, pagos recientes, gastos, docs)
- CRUD `/leases`, ocupantes asociados
- CRUD `/payments`, `/expenses`
- `POST /documents` (multipart), `GET /documents?propertyId=`, `DELETE /documents/:id`
- CRUD `/users` — **solo ADMIN**

### Validación y errores
- Zod en body/query
- Respuestas de error: `{ error: string, message: string, details?: unknown }`
- Códigos HTTP coherentes (400/401/403/404/409)

### Archivos
- Tipos: jpeg, png, webp, pdf
- Tamaño máx.: 10 MB
- Servidos vía ruta autenticada o estática controlada bajo `/uploads`

## 6. Auth y permisos

| Acción | Admin | Operador |
|--------|-------|----------|
| Login, dashboard, búsqueda, CRUD operativo | Sí | Sí |
| Gestión de usuarios | Sí | No |
| Soft-delete propiedad / borrar documentos | Sí | Limitado: docs sí; soft-delete propiedad solo Admin |
| Hard-delete | No en v1 | No |

Seed: usuario `admin` con password temporal documentada en README (cambiar en primer uso).

## 7. UI / UX

Objetivo: **visiblemente linda y fluida**, no un panel genérico.

### Dirección visual
- Identidad institucional: azul navy / slate profundo, acentos contenidos, tipografía expresiva (no Inter/Roboto/Arial por defecto)
- Fondo con atmósfera ligera (gradiente sutil o patrón muy suave); evitar look “AI default” (púrpura, cream+terracota, newspaper)
- Dashboard como composición clara: marca/producto, KPIs, bloques de pendientes — sin saturar el primer viewport
- Cards solo donde aportan interacción o agrupación real (KPIs, ítems accionables)
- Micro-interacciones: transiciones de página/panel, hover estados, toasts, skeletons de carga (2–3 motions intencionales mínimo)
- Responsive usable en desktop primero; no roto en tablet/móvil

### Pantallas
1. Login  
2. Resumen (inicio) + búsqueda en header  
3. Propiedades (listado + ficha con tabs: datos, contrato, pagos, gastos, documentos)  
4. Pagos  
5. Gastos  
6. Usuarios (Admin)

### Librerías UI (orientativas)
- Estilos: Tailwind CSS + tokens CSS propios
- Iconos: lucide-react
- Motion: CSS transitions + framer-motion donde aporte
- Forms: React Hook Form + Zod

## 8. Reglas de negocio clave

1. Máximo un `Lease` ACTIVE por `Property`.  
2. `Payment.period` único por `leaseId`.  
3. Expenses y Documents siempre con `propertyId`.  
4. Baja de propiedad = soft-delete; no aparece en listados activos ni KPIs de planta activa.  
5. Dashboard “pendiente de cobro”: leases ACTIVE de tipo RENTAL sin payment para el período mes corriente (o mes seleccionado).

## 9. Testing y verificación

- API: tests de login, 403 operador en `/users`, CRUD property, unique payment period, search
- Manual: checklist en README (login → resumen → alta propiedad → upload → pago → gasto → búsqueda → usuario admin)
- No se declara “listo” sin correr API tests + smoke manual local

## 10. Criterios de éxito

- Un operador puede encontrar un inmueble o inquilino en segundos y ver pagos/gastos asociados
- El inicio muestra un resumen accionable del mes
- Admin puede crear el 2º/3º usuario sin tocar la base a mano
- Todo corre en local con Docker Postgres + carpetas de upload
- Costo de producción futuro: un solo VPS pequeño es suficiente (app + db + disco)

## 11. Decisiones cerradas

| Tema | Decisión |
|------|----------|
| Alcance | MVP cliente + base para IPC/recibos |
| SQL | SQLite (local y prod liviana); Postgres diferido |
| Archivos | Disco local del servidor |
| Usuarios concurrentes | ≤ 3 |
| Hosting | Local primero; VPS barato después |
| Roles | Admin + Operador |
| Arquitectura | Vite React + Express + Prisma |
| UI | Prioridad estética y fluidez |
