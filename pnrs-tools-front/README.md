
# PNRs-Tools Frontend ✈️

Interfaz web en React 19 para gestionar PNRs de Iberia: generación automática NDC, registro manual, ABM, importación CSV e inyección de disrupciones.

## 🧱 Stack Tecnológico

| Capa | Tecnología |
|---|---|
| Framework | React 19 |
| Lenguaje | TypeScript 6 |
| Build Tool | Vite 8 |
| Bundler | Rolldown |
| Compilador | Babel + React Compiler |
| Linting | ESLint 10 + typescript-eslint |

## 📁 Estructura del Proyecto

```
src/
├── components/
│   ├── common/        # Componentes reutilizables
│   │   ├── ConfirmModal.tsx
│   │   ├── ConsoleLog.tsx
│   │   ├── FlightTypeSelector.tsx
│   │   ├── Modal.tsx
│   │   ├── NavBar.tsx
│   │   ├── RecordSelector.tsx
│   │   ├── SegmentForm.tsx
│   │   ├── Toast.tsx
│   │   └── VpnStatusBadge.tsx
│   └── views/         # Vistas principales
│       ├── HomeView.tsx
│       ├── GeneratorView.tsx
│       ├── RegistroView.tsx
│       ├── AbmView.tsx
│       ├── DisruptionsView.tsx
│       └── ImportView.tsx
├── hooks/             # Custom hooks
│   ├── useApi.ts
│   ├── useSegments.ts
│   ├── useToast.ts
│   └── useVpnStatus.ts
├── services/
│   └── api.ts         # Cliente HTTP centralizado
├── types/
│   └── index.ts
├── utils/
│   ├── dateUtils.ts
│   └── formatters.ts
├── App.tsx            # Router manual + estado global
├── main.tsx
└── index.css
```

## 🧭 Vistas / Módulos

| Vista | Ruta interna | Funcionalidad |
|---|---|---|
| 🏠 Home | `home` | Dashboard con accesos rápidos |
| ✨ Generar | `generarV2` | Generación NDC One-Way / Round-Trip con streaming SSE |
| 📋 Registrar | `registro` | Ingreso manual de PNRs con validaciones |
| 📂 Importar | `importar` | Carga masiva desde CSV con mapeo de columnas |
| ⚙️ Administrar | `abm` | ABM de PNRs con control de estados |
| ⚡ Disrupción | `disrupciones` | Inyección SOAP (UN/UNTK/FLCH) + Mocks INT/PRE |

## 🔄 Tipos de Vuelo Soportados

- `one-way` — Solo ida
- `round-trip` — Ida y vuelta
- `connecting-one-way` — Ida con conexión
- `connecting-round-trip` — Ida y vuelta con conexiones

## 🎨 Características de UI

- **Glassmorphism** con `backdrop-filter` y transparencias.
- **Terminal de logs** en tiempo real (consola estilo hacker).
- **Badges de estado VPN** con semáforo visual.
- **Toasts** no bloqueantes.
- **Modales de confirmación** para acciones destructivas.
- **SSE streaming** para generación de PNRs con logs en vivo.

## 🚀 Instalación y Ejecución

```bash
npm install
npm run dev        # Vite dev server en 0.0.0.0:5173
npm run build      # Build de producción
npm run preview    # Preview del build
npm run lint       # ESLint
```

## 🔗 Configuración de Proxy

Vite redirige automáticamente `/api/*` al backend:

```ts
// vite.config.ts
proxy: {
  '/api': {
    target: 'http://localhost:3000',
    changeOrigin: true,
  }
}
```

## ⚠️ Consideraciones

- Requiere el backend corriendo en `localhost:3000`.
- Operaciones de disrupción requieren **VPN activa** hacia infraestructura Iberia.
- React Compiler está habilitado vía Babel para optimización automática de re-renders..
 