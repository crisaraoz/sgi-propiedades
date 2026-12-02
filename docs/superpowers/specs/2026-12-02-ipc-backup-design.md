# IPC + Respaldo — diseño

## Alcance
- Índices mensuales IPC (`IpcIndex`: period YYYY-MM, variation %)
- Pantalla Aumentos por IPC (calcular y aplicar a `Lease.monthlyAmount`)
- Pantalla Respaldo e Índices (CRUD índices + export/import JSON)

## Reglas
- Acumulado N meses (frecuencia del contrato) compuestos hasta mes fin seleccionado
- Aplicar: actualiza monto y avanza `nextAdjustmentDate` en N meses
- Backup JSON v1: properties, occupants, leases, payments, expenses, receipts, ipcIndices (sin hashes de usuarios)
