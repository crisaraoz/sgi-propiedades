# Modo demo (localStorage) — diseño

## Objetivo
Desplegar solo el front en Vercel para que el cliente pruebe sin API ni BD.

## Enfoque
- `VITE_DEMO_MODE=true` en build de Vercel
- `apiFetch` / login interceptan y usan un router en memoria + `localStorage`
- Seed demo con propiedades, contratos (frecuencia IPC), pagos, índices
- Backup export/import y “Restablecer datos de demostración” operan sobre el store local
- Documentos: metadata fake (sin archivos reales)

## Deploy
- Root Directory: `apps/web`
- `vercel.json` SPA rewrites
- Build: `npm run build`
