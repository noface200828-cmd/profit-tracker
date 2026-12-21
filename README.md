# Profit Tracker para Shopify

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fnoface200828-cmd%2Fprofit-tracker&env=STORES,APP_PASSWORD_HASH,SESSION_SECRET,DATABASE_URL,CRON_SECRET&envDescription=Mira%20la%20secci%C3%B3n%20%22Instalarla%20para%20ti%22%20del%20README&project-name=profit-tracker)

Web app privada que calcula el **beneficio neto real** de tus tiendas Shopify: IVA por país (OSS), reembolsos, comisiones reales de Shopify Payments, coste de producto y envío del proveedor por país, y gastos fijos prorrateados por día. Siempre ves dos cifras: **beneficio con IVA descontado** y **beneficio sin restar IVA**.

## Instalarla para ti (si te la ha pasado un colega)

Cada persona tiene **su propia copia**: su base de datos, sus credenciales y su contraseña. Nadie ve los datos de nadie y es gratis (Supabase + Vercel en plan gratuito). Unos 15 minutos:

1. **Copia el repo.** Haz un *fork* en GitHub (o "Use this template") a tu cuenta.
2. **Base de datos.** Crea un proyecto gratis en [Supabase](https://supabase.com) (región Frankfurt). Project Settings → Database → Connection string → **Transaction pooler** → cópiala con tu contraseña. Esa es tu `DATABASE_URL`.
3. **Contraseña de la app.** En Mac, con `.env.local` relleno, `npm install && npm run claves` te pide la contraseña y copia todas las variables para pegarlas de una vez en Vercel. A mano, con Node instalado: `npm install && npm run hash-password -- "tu-contraseña"` → eso es `APP_PASSWORD_HASH`. Genera también `SESSION_SECRET` y `CRON_SECRET` (`openssl rand -base64 48`, uno para cada uno).
4. **Despliega.** En [Vercel](https://vercel.com) → Add New → Project → importa tu fork (o usa el botón *Deploy* de arriba si el repo es público). Añade las variables:
   - `STORES` = tus tiendas, p. ej. `MITIENDA:Mi Tienda` (la clave en mayúsculas, sin espacios)
   - `DATABASE_URL`, `APP_PASSWORD_HASH`, `SESSION_SECRET`, `CRON_SECRET`
   - `SHOPIFY_MITIENDA_SHOP`, `SHOPIFY_MITIENDA_CLIENT_ID`, `SHOPIFY_MITIENDA_CLIENT_SECRET` (ver [Conectar una tienda Shopify](#conectar-una-tienda-shopify))
   - Opcional: `PRINTIFY_API_TOKEN`
5. Entra en tu URL de Vercel, ve a **Ajustes** → *Probar conexión* → *Importar productos* → *Importar histórico de pedidos* → *Registrar webhooks*.
6. Rellena **Costes** (o importa un CSV) y **Gastos** (tus suscripciones). En **Ajustes → Cálculo** elige tu régimen de IVA (con o sin OSS).

Ningún dato, token ni contraseña está en el repo: todo va en variables de entorno de tu Vercel o en tu propia base de datos.

## Qué hay dentro

| Parte | Dónde | Por qué así |
|---|---|---|
| Motor de cálculo | `src/lib/calc/` | Módulo **puro** (sin BD ni UI): entra un pedido, sale su desglose. Así se testea aislado (`npm test`). |
| Base de datos | `src/db/schema.ts`, migraciones en `drizzle/` | Drizzle ORM sobre Postgres. En local usa **PGlite** (Postgres embebido en un archivo), en producción **Supabase**. |
| Shopify | `src/lib/shopify/` | Admin GraphQL API `2026-10`, token con *client credentials grant*, importación, webhooks con HMAC y reconciliación. |
| Proveedores | `src/lib/suppliers/` | Interfaz común `SupplierAdapter`. Printify por API; Teemdrop y AliExpress manual + CSV. |
| UI | `src/app/(app)/` | Next.js 16 (App Router) + Tailwind, modo oscuro, pensado para móvil. |
| Objetivos | `src/lib/calc/goals.ts`, `src/app/(app)/objetivos/` | Metas de día, semana y mes propuestas con tu ritmo real, rachas, niveles, misiones, logros y bote de premios. No guarda puntuaciones: todo se deduce de los pedidos. |
| Informe | `src/app/(app)/informe/`, `src/app/api/informe/csv/` | Cuenta de resultados por días, semanas o meses, y descarga en CSV. |
| Login | `src/proxy.ts`, `src/lib/auth/` | Un solo usuario: contraseña (hash bcrypt) + cookie firmada (JWT), con un máximo de 10 intentos por conexión cada cuarto de hora. Todo es privado salvo webhooks (HMAC) y cron (secreto). |

### Cómo se calcula (por pedido)

```
Cobrado          = subtotal + envío cobrado − descuentos      (+ IVA si tus precios no lo incluyen)
Cobrado neto     = Cobrado − reembolsos
IVA              = IVA contenido en el cobrado neto, con el tipo del país del cliente (OSS)
Beneficio s/IVA  = Cobrado neto − comisión pasarela − comisión Shopify − COGS
Beneficio c/IVA  = Beneficio s/IVA − IVA
```

- **COGS** = (coste producto + manipulación) × unidades + envío del proveedor según país (tarifa de la 1ª unidad + tarifa "adicional" para el resto). Se usa el coste **vigente en la fecha del pedido** (historial). Si Printify informa el coste real del pedido, **ese manda**.
- Las unidades reembolsadas **antes de enviarse** (restock tipo *cancel*) no generan COGS; el resto sí (en dropshipping la taza ya se ha pagado).
- La comisión de pasarela no se devuelve al reembolsar (así funciona Shopify Payments).
- **IVA**: por defecto régimen **sin OSS** (IVA español 21 % en toda la UE). Si te das de alta en OSS, cámbialo en Ajustes y se aplicará el tipo del país del cliente. Ajustes enseña cuánto llevas y avisa al acercarte a los 10.000 €/año de ventas a otros países UE.
- **Gastos fijos**: mensual = importe / días del mes, anual = importe / días del año, puntual = todo el día de la fecha. Los compartidos se reparten a partes iguales entre tiendas.
- Producto sin coste → el pedido se marca como **incompleto** y sale el primero en Costes, pero no se rompe nada.
- **Contar desde** (Ajustes): lo anterior a esa fecha se guarda pero no suma. La excepción es el umbral OSS, que por ley cuenta el año entero.

## Arrancar en local

Necesitas Node 22+.

```bash
npm install
cp .env.example .env.local          # y pon APP_PASSWORD=lo-que-quieras
npm run db:seed -- demo             # crea datos de ejemplo (tazas DE/IT) en tus tiendas de STORES
npm run dev                         # http://localhost:3000
```

Sin `DATABASE_URL` la base de datos es un archivo en `.data/pglite` y las migraciones se aplican solas.

**En Mac, para el día a día:** doble clic en `abrir.command`. Compila la app si hay versión nueva, la arranca (bastante más rápida que `npm run dev`) y abre el navegador. Cierra la ventana de Terminal para apagarla.

Otros comandos:

```bash
npm test                 # tests del motor de cálculo y del HMAC
npm run typecheck
npm run db:generate      # genera una migración nueva tras cambiar src/db/schema.ts
npm run hash-password -- "tu-contraseña"
```

## Usarla como app en el móvil

Necesita la app desplegada con HTTPS (p. ej. tu URL de Vercel).

- **iPhone (Safari)**: abre la URL → botón *Compartir* → *Añadir a pantalla de inicio* → *Añadir*.
- **Android (Chrome)**: abre la URL → menú ⋮ → *Instalar aplicación* (o *Añadir a pantalla de inicio*).

La primera vez pedirá la contraseña dentro de la app; la sesión dura 30 días. Lo primero que se ve es el beneficio neto de hoy, y se actualiza solo mientras la app está abierta. Hace falta conexión: no hay *service worker* a propósito, para no dejar datos financieros guardados en el teléfono. Sin sesión solo se sirven el login, el manifest y los iconos (lista exacta en `src/lib/auth/public-paths.ts`).

## Variables de entorno

Mira `.env.example`. Resumen:

| Variable | Para qué |
|---|---|
| `APP_PASSWORD_HASH` | Hash bcrypt de tu contraseña (producción), tal cual o en base64. En local vale `APP_PASSWORD` en claro. |
| `SESSION_SECRET` | ≥ 32 caracteres aleatorios (`openssl rand -base64 48`). |
| `DATABASE_URL` | Cadena de Supabase (*Transaction pooler*, puerto 6543). Obligatoria en Vercel. |
| `SHOPIFY_<TIENDA>_SHOP` / `_CLIENT_ID` / `_CLIENT_SECRET` | Credenciales de cada tienda (`<TIENDA>` = la clave que pusiste en `STORES`). |
| `PRINTIFY_API_TOKEN` | Token personal de Printify. |
| `CRON_SECRET` | Protege `/api/cron/sync`. |
| `APP_URL` | Solo si usas dominio propio (para registrar webhooks). |

Los secretos **solo** viven en variables de entorno del servidor: nunca llegan al navegador ni al repo.

## Conectar una tienda Shopify

Desde enero de 2026 ya no se pueden crear *custom apps* en el admin de Shopify. Ahora se hace en el **Dev Dashboard** y el token se obtiene con el *client credentials grant* (dura 24 h; la app lo renueva sola). Doc: <https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant>

1. Entra en <https://dev.shopify.com> con la misma cuenta con la que administras la tienda.
2. **Create app** → ponle de nombre `Profit Tracker`.
3. En la versión de la app, en **Access scopes**, marca solo lectura:
   `read_orders`, `read_all_orders` (para el histórico de más de 60 días), `read_products`, `read_inventory`, `read_shopify_payments_payouts`.
   Si Shopify pide justificar `read_all_orders`: "cálculo de beneficio histórico de mi propia tienda".
4. **Release** la versión y luego **Install app** en la tienda.
5. En **Settings** copia el **Client ID** y el **Client secret**.
6. Ponlos en Vercel (o en `.env.local`):
   `SHOPIFY_MITIENDA_SHOP=mitienda` (el subdominio de `mitienda.myshopify.com`), `SHOPIFY_MITIENDA_CLIENT_ID=…`, `SHOPIFY_MITIENDA_CLIENT_SECRET=…`.
7. En la app: **Ajustes → Mi Tienda → Probar conexión → Importar productos → Importar histórico de pedidos → Registrar webhooks**.
8. Repite con cada tienda. Una sola app del Dev Dashboard puede instalarse en las dos tiendas si están en tu misma organización; entonces el Client ID/secret es el mismo.

**Tienda nueva**: añádela a `STORES` (o Ajustes → *Añadir tienda*) y define `SHOPIFY_NUEVA_*`.

### Sincronización automática

- **Al usar la app**: al abrirla, y cada 10 minutos mientras está abierta, trae lo nuevo de Shopify y Printify. El botón «Actualizado hace X min» lo fuerza. Funciona también en local, donde no llegan webhooks.
- **Webhooks**: `orders/create`, `orders/updated`, `orders/cancelled`, `refunds/create`, `products/create`, `products/update`, `products/delete` → `/api/webhooks/shopify`. Se verifica la firma HMAC con el *client secret* y se ignoran duplicados.
- **Reconciliación**: Vercel Cron llama a `/api/cron/sync` cada día a las 04:00 UTC y vuelve a leer lo modificado en los últimos 3 días (por si se perdió un webhook) y los costes de Printify.
- Productos nuevos entran solos como **sin coste asignado** y aparecen en **Costes**.

## Printify

1. Printify → **My profile → Connections → Generate** token (permisos de lectura de shops y orders).
2. `PRINTIFY_API_TOKEN=…` en Vercel.
3. Ajustes → **Traer costes de Printify**. Se casan con Shopify por el id del pedido.

> Verificado con pedidos reales: `line_items[].cost` ya es el total de la línea. El coste del pedido = producto + envío + IVA que cobra Printify.

**Teemdrop / AliExpress**: por ahora coste manual o CSV. Ninguno ofrece una API pública de pedidos estable para tiendas pequeñas; cuando quieras se puede añadir un adaptador que lea su exportación CSV de pedidos.

## Desplegar (gratis)

1. **Supabase** → New project (región *Frankfurt*). Project Settings → Database → *Connection string* → **Transaction pooler** → cópiala con tu contraseña.
2. **Vercel** → Add New → Project → importa el repo `profit-tracker`.
3. Variables de entorno: `STORES`, `DATABASE_URL`, `APP_PASSWORD_HASH`, `SESSION_SECRET`, `CRON_SECRET` y las de Shopify/Printify.
4. Deploy. Las migraciones y las tiendas de `STORES` se crean solas al primer arranque (`AUTO_MIGRATE=false` para desactivar las migraciones).
5. Si ya la usabas en local, pasa tus datos con la app cerrada (el destino tiene que estar vacío; tu copia solo se lee):
   `cp -R .data/pglite /tmp/pt-copia && PGLITE_DIR=/tmp/pt-copia DATABASE_URL=… npm run db:copy`
6. Entra, ve a **Ajustes** y conecta tiendas. Si quieres ver la demo primero: *Cargar datos de ejemplo* (y luego *Borrar*).

## Datos de ejemplo

`npm run db:seed -- demo` (o el botón de Ajustes) genera ~120 días de pedidos de tazas a DE/IT con descuentos, reembolsos parciales, cancelaciones, PayPal, una subida de coste del proveedor y un producto sin coste. Todo lleva el prefijo `demo:` y se borra sin tocar tus datos reales.
