# ✈️ PNRs-TOOLS — Sistema Integral de Gestión de PNRs Iberia

> Plataforma fullstack para la automatización de reservas NDC, gestión de PNRs en SQLite e inyección de disrupciones SOAP al sistema **Reaccom Admin** de Iberia.

## 🏗️ Arquitectura General

```
┌─────────────────────────────────────────────────────────────┐
│                    PNRs-TOOLS (Monorepo)                    │
├──────────────────────────┬──────────────────────────────────┤
│   🎨 FRONTEND (React)    │      🖥️ BACKEND (Node.js)        │
│   Puerto: 5173           │      Puerto: 3000                │
│   Vite 8 + React 19      │      Express 5 + TypeScript 6    │
├──────────────────────────┴──────────────────────────────────┤
│                        SQLite 3                             │
│              (pnrs_database.db compartido)                  │
└──────────────────────────┬──────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
   🌐 Iberia NDC     📡 Reaccom SOAP    🔐 Keycloak OAuth
   (int/pre.iberia)  (Disrupciones)     (Autenticación)
```

## 🧱 Stack Tecnológico Unificado

| Capa | Frontend | Backend |
|---|---|---|
| **Runtime** | Browser | Node.js 20+ |
| **Lenguaje** | TypeScript 6 | TypeScript 6 (ESM) |
| **Framework** | React 19 | Express 5 |
| **Build / Tooling** | Vite 8 + Rolldown + Babel | tsx + nodemon |
| **Persistencia** | — | SQLite 3 |
| **HTTP Client** | Fetch nativo | Axios + Fetch |
| **Documentación** | — | Swagger UI |
| **Linting** | ESLint 10 + typescript-eslint | — |

## 📁 Estructura del Proyecto

```
PNRs-TOOLS/
├── pnrs-tools-front/          # 🎨 Interfaz web React
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/        # UI reutilizable (Modal, Toast, NavBar...)
│   │   │   └── views/         # Vistas principales (6 módulos)
│   │   ├── hooks/             # useApi, useSegments, useToast, useVpnStatus
│   │   ├── services/api.ts    # Cliente HTTP centralizado
│   │   ├── types/             # Tipos compartidos
│   │   └── utils/             # dateUtils, formatters
│   └── vite.config.ts         # Proxy /api → localhost:3000
│
└── pnrs-tools-back/           # 🖥️ API REST Node.js
    ├── src/
    │   ├── config/            # endpoints.config.ts
    │   ├── controllers/       # pnr.controller, ndc.controller
    │   ├── entities/          # pnr.entity.ts (dominio)
    │   ├── services/
    │   │   ├── ndc.service.ts           # One-Way NDC
    │   │   ├── round-trip.service.ts    # Round-Trip NDC
    │   │   ├── ndc-roundtrip.service.ts # NDC alterno
    │   │   ├── soap.service.ts          # Disrupciones
    │   │   └── SOAP/soap-envelope.factory.ts  # Strategy Pattern
    │   ├── storage/database.ts          # SQLite + migraciones
    │   └── server.ts                    # Bootstrap + Firewall IP
    └── data/pnrs_database.db            # BD compartida
```

## 🧭 Módulos Funcionales

| Módulo | Descripción | Flujo |
|---|---|---|
| 🏠 **Home** | Dashboard con accesos rápidos | Frontend |
| ✨ **Generar PNR** | Flujo NDC One-Way / Round-Trip con SSE streaming | Front → Back → Iberia NDC |
| 📋 **Registrar** | Ingreso manual de PNRs con validaciones | Front → Back → SQLite |
| 📂 **Importar** | Carga masiva desde CSV | Front → Back → SQLite |
| ⚙️ **Administrar (ABM)** | ABM de PNRs con control de estados | Front ↔ Back ↔ SQLite |
| ⚡ **Disrupciones** | Inyección SOAP (UN/UNTK/FLCH) + Mocks | Front → Back → Reaccom |

## 🔄 Flujo de Datos Principal

```
Usuario → React UI → fetch('/api/...') → Express Controller
                                              ↓
                              ┌────────────────┴────────────────┐
                              ↓                                 ↓
                    [NDC Service]                      [SOAP Service]
                    Iberia Booking Flow                Disruption Injection
                              ↓                                 ↓
                    SQLite (pnr_tickets + pnr_segments)   Reaccom Admin
```

## 🗄️ Modelo de Datos (SQLite)

```sql
pnr_tickets (cabecera)
├── id, flight_type, pnr, surname
├── is_amadeus, user_creation, user_abm
└── mocked_at_int, mocked_at_pre, created_at

pnr_segments (tramos)
├── id, ticket_id (FK), direction (GO/RETURN), sequence
├── flight, origin_from, destination_to, date, time
├── flight_class, rerouting, disruption_type
└── status: FREE_TO_USE → RESERVE_TO_USE → UTILIZED → BURNED/EXPIRED
```

## 🔌 Endpoints Backend (resumen)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/records/:type` | Listar PNRs por tipo |
| POST | `/api/save` | Crear registro manual |
| PUT | `/api/update` | Actualizar ABM |
| POST | `/api/v2/generate-pnr-stream` | Generar PNR One-Way (SSE) |
| POST | `/api/ndc/round-trip` | Generar PNR Round-Trip |
| POST | `/api/disruption/{un,untk,flch}` | Inyectar disrupción SOAP |
| POST | `/api/disruption/mock-{int,pre}` | Mock entornos |
| GET | `/api/vpn-status` | Estado VPN |
| GET | `/api-docs` | Swagger UI |

## 🔐 Seguridad

- **Whitelist de IPs** vía `ALLOWED_IPS` en `.env`
- **CORS** dinámico
- **OAuth2** client_credentials contra Keycloak Iberia
- **VPN requerida** para operaciones de disrupción

## 🚀 Instalación Rápida

```bash
# Backend
cd pnrs-tools-back
npm install
cp .env.example .env   # Configurar credenciales Iberia
npm run dev            # http://localhost:3000

# Frontend (en otra terminal)
cd pnrs-tools-front
npm install
npm run dev            # http://localhost:5173
```

## ⚙️ Variables de Entorno Clave (Backend)

```env
PORT=3000
LOCAL_IP=192.168.x.x
ALLOWED_IPS=192.168.1.10,10.0.0.5

# Iberia NDC
AUTH_URL=...
AUTH_BASIC_CREDENTIALS=...
HOST_URL=https://int-ibisservices.iberia.com
COOKIE_STRING=...

# Disrupciones SOAP
MOCK_INT_URL=...
MOCK_PRE_URL=...
SOAP_DISRUPTION_URL=...
```

## 🎨 Características UI Destacadas

- **Glassmorphism** con `backdrop-filter`
- **Terminal de logs** en tiempo real (estilo hacker)
- **SSE streaming** para generación de PNRs con logs en vivo
- **Badges VPN** con semáforo visual
- **Toasts** no bloqueantes + **Modales** de confirmación
- **React Compiler** habilitado vía Babel

## 🏗️ Patrones de Diseño Aplicados

- **Strategy Pattern** → `SoapEnvelopeFactory` (UN/UNTK/FLCH)
- **Repository Pattern** → `database.ts` (SQLite singleton)
- **Orquestador de flujo NDC** con pasos encadenados
- **Migraciones defensivas** sobre SQLite existente
- **Custom Hooks** en frontend (`useSegments`, `useVpnStatus`)

## 📊 Estados de Segmento (Máquina de Estados)

```
FREE_TO_USE → RESERVE_TO_USE → UTILIZED → BURNED / EXPIRED
```

## 📚 Documentación Adicional

- **README Backend detallado**: [`pnrs-tools-back/README.md`](./pnrs-tools-back/README.md)
- **README Frontend detallado**: [`pnrs-tools-front/README.md`](./pnrs-tools-front/README.md)
- **Swagger UI**: http://localhost:3000/api-docs (con backend corriendo)

---

**Desarrollado para automatización de operaciones Iberia NDC + Reaccom Admin**
