# SGI — Gestión de propiedades

Monorepo (`apps/api` + `apps/web`) para administrar inmuebles, contratos, pagos, gastos y documentos. Base de datos **SQLite** en archivo local; **Docker no es necesario** para desarrollo.

## Requisitos

- **Node.js 20+** y npm (workspaces en la raíz)
- Opcional: copiar variables de entorno
  - `apps/api/.env` — por defecto `DATABASE_URL=file:./dev.db`, `PORT=4000`
  - `apps/web/.env` — `VITE_API_URL=http://localhost:4000` (ver `apps/web/.env.example`)

> El archivo `docker-compose.yml` en la raíz es un **resto opcional** (Postgres) del diseño inicial. El proyecto actual usa SQLite; podés ignorar Docker salvo que lo adaptes vos.

## Instalación y base de datos

Desde la raíz del repositorio:

```bash
npm install
npm run db:migrate -w apps/api
npm run db:seed -w apps/api
```

El seed crea el usuario administrador inicial (**cambiar en producción**):

| Usuario | Contraseña |
|---------|------------|
| `admin` | `admin123` |

## Desarrollo

En dos terminales:

```bash
npm run dev:api
npm run dev:web
```

- API: `http://localhost:4000`
- Web: `http://localhost:5173`

## Modo demo (sin API / Vercel)

El front puede correr **100% en el navegador** con datos en `localStorage` (ideal para mostrar al cliente en Vercel).

```bash
npm run dev:demo          # local
npm run build:demo        # build estático
```

Login demo: `admin` / `admin123`

### Deploy en Vercel

1. Importar el repo `sgi-propiedades`
2. Framework preset: Other
3. Build Command: `npm run build:demo`
4. Output Directory: `apps/web/dist`
5. Environment Variable: `VITE_DEMO_MODE=true`
6. (Opcional) Root Directory vacío; el `vercel.json` de la raíz ya apunta al web

Los datos viven en el navegador de cada visitante; desde **Respaldo e Índices IPC** se puede exportar/importar JSON o restablecer el seed.

## Scripts útiles

| Comando | Descripción |
|---------|-------------|
| `npm run dev:api` | API con recarga |
| `npm run dev:web` | Frontend Vite |
| `npm run dev:demo` | Frontend en modo demo (localStorage) |
| `npm run build:demo` | Build estático para Vercel |
| `npm run test -w apps/api` | Tests de API (Vitest) |
| `npm run build -w apps/web` | Build de producción del frontend |

## Checklist manual de verificación

- [ ] Login con `admin` / `admin123` y cierre de sesión
- [ ] Resumen: KPIs y enlaces a pendientes de cobro / vencimientos
- [ ] Propiedades: alta, detalle, edición y baja lógica
- [ ] Contrato, ocupantes, pagos (período único), gastos y documentos en detalle
- [ ] Módulos Pagos y Gastos con filtro por propiedad
- [ ] Búsqueda global en la barra superior
- [ ] Usuarios (solo admin): alta operador, edición; operador sin menú Usuarios
- [ ] Toasts al guardar / errores en formularios

## Hosting futuro

Para un despliegue de bajo costo se puede usar un **VPS barato** (o similar): Node para la API, servir el build estático de `apps/web` detrás de nginx/Caddy, SQLite en disco (o migrar a Postgres si crece el volumen), y `JWT_SECRET` + contraseñas reales en variables de entorno. No hace falta Docker en ese escenario.