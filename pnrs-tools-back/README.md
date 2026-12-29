
# PNRs-Tools Backend 🚀

Backend Node.js/Express que centraliza la automatización de reservas NDC de Iberia, la gestión de PNRs en SQLite y la inyección de disrupciones SOAP al sistema **Reaccom Admin**.

## 🧱 Stack Tecnológico

| Capa | Tecnología |
|---|---|
| Runtime | Node.js 20+ |
| Framework | Express 5 |
| Lenguaje | TypeScript 6 (ESM) |
| Persistencia | SQLite 3 (`sqlite` + `sqlite3`) |
| HTTP Client | Axios + Fetch nativo |
| Documentación | Swagger UI (`swagger-jsdoc`) |
| Dev Tools | tsx, nodemon |

## 📁 Estructura del Proyecto

```
src/
├── config/              # Constantes y endpoints externos
│   └── endpoints.config.ts
├── controllers/         # Capa de routing y orquestación HTTP
│   ├── pnr.controller.ts
│   └── ndc.controller.ts
├── entities/            # Entidades de dominio
│   └── pnr.entity.ts
├── services/            # Lógica de negocio
│   ├── ndc.service.ts            # IberiaBookingService (One-Way NDC)
│   ├── round-trip.service.ts     # RoundTripService (Round-Trip NDC)
│   ├── ndc-roundtrip.service.ts  # NdcRoundTripService (NDC alterno)
│   ├── pnr.service.ts            # Helpers de formato
│   ├── soap.service.ts           # Disrupciones SOAP + Mocks
│   └── SOAP/
│       └── soap-envelope.factory.ts  # Patrón Strategy (UN/UNTK/FLCH)
├── storage/
│   └── database.ts      # Singleton SQLite + migraciones defensivas
├── types/
│   └── pnr.types.ts
└── server.ts            # Bootstrap Express + Swagger + Firewall IP
```

## 🔌 Endpoints Principales

### Gestión de PNRs
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/records/:type` | Listar PNRs por tipo de vuelo |
| POST | `/api/save` | Crear registro manual |
| PUT | `/api/update` | Actualizar registro (ABM) |

### Generación NDC (Iberia)
| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/v2/generate-pnr` | Generar PNR One-Way (sincrónico) |
| POST | `/api/v2/generate-pnr-stream` | Generar PNR One-Way (SSE streaming) |
| POST | `/api/ndc/round-trip` | Generar PNR Round-Trip |
| POST | `/api/ndc/round-trip-stream` | Generar PNR Round-Trip (SSE) |

### Disrupciones
| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/disruption/mock-int` | Mock entorno INT |
| POST | `/api/disruption/mock-pre` | Mock entorno PRE |
| POST | `/api/disruption/un` | Inyectar disrupción UN |
| POST | `/api/disruption/untk` | Inyectar disrupción UNTK |
| POST | `/api/disruption/flch` | Inyectar disrupción FLCH |
| GET | `/api/vpn-status` | Estado de conectividad VPN |

### Documentación
- **Swagger UI**: `http://localhost:3000/api-docs`

## 🔐 Seguridad

- **Whitelist de IPs**: Middleware que filtra peticiones por IP autorizada (`ALLOWED_IPS` en `.env`).
- **CORS**: Configurado dinámicamente.
- **Autenticación NDC**: OAuth2 client_credentials contra Keycloak de Iberia.

## ⚙️ Variables de Entorno (`.env`)

```env
PORT=3000
LOCAL_IP=192.168.x.x
ALLOWED_IPS=192.168.1.10,10.0.0.5

# Iberia NDC
AUTH_URL=https://...
AUTH_BASIC_CREDENTIALS=Basic ...
AUTH2_HEADER=Basic ...
HOST_URL=https://int-ibisservices.iberia.com
HOST_URL_ORM=...
COOKIE_STRING=...

# Disrupciones SOAP
MOCK_INT_URL=http://...
MOCK_PRE_URL=http://...
SOAP_DISRUPTION_URL=https://...

# Retardos anti-bot NDC
NDC_DELAY_MIN=500
NDC_DELAY_MAX=1500
```

## 🚀 Instalación y Ejecución

```bash
npm install
npm run dev        # Desarrollo con tsx watch
npm run build      # Compilar a dist/
npm start          # Producción
```

## 🗄️ Modelo de Datos

**`pnr_tickets`**: Cabecera del PNR (flight_type, pnr, surname, is_amadeus, user_creation, user_abm, mocked_at_int, mocked_at_pre).

**`pnr_segments`**: Tramos (direction GO/RETURN, sequence, flight, origin_from, destination_to, date, time, flight_class, rerouting, disruption_type, schedule_change_type, is_invoiced, export_data, status).

**Estados de segmento**: `FREE_TO_USE` → `RESERVE_TO_USE` → `UTILIZED` → `BURNED` / `EXPIRED`.

## 🏗️ Patrones de Diseño Aplicados

- **Strategy Pattern** (`SoapEnvelopeFactory`): Construcción polimórfica de envelopes SOAP según tipo de disrupción.
- **Repository Pattern** implícito en `database.ts`.
- **Orquestador de flujo NDC** con pasos encadenados y logs por etapa.
- **Migraciones defensivas** sobre SQLite existente.
 