# Huecos BGA

Mapa ciudadano para registrar, consultar y gestionar daños viales en Bucaramanga. El MVP separa la consulta pública de la gestión administrativa: cualquier persona puede explorar reportes y su historial; solo administradores autorizados pueden cambiar estados.

![React](https://img.shields.io/badge/React-18.3.1-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.5.4-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6.4.6-646CFF?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white)
![PostGIS](https://img.shields.io/badge/PostGIS-Geospatial-5CAE58)
![MapLibre](https://img.shields.io/badge/MapLibre-GL%20JS-396CB2)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)

> Aún no se publican badges dinámicos de estado del workflow porque falta conocer la URL pública del repositorio. El proyecto tampoco declara licencia ni tiene cobertura de pruebas configurada.

## Alcance actual

- Mapa e historial públicos con filtros por municipio, barrio, estado, tipo y área visible.
- Reportes organizados por barrio, con dirección, referencia, ubicación y hasta cinco fotos.
- Detalle de reporte en modo lectura para la comunidad; las fotos de reportes visibles se pueden consultar públicamente.
- En `/admin`, vista compacta navegable por tarjeta; el detalle incluye miniaturas, carrusel y ampliación de fotos.
- Panel `/admin` protegido por sesión y pertenencia a `public.admin_users`.
- Gestión administrativa de estados: pendiente, publicado, en cuadrilla, reparado y rechazado.
- Envío mediante Supabase Edge Function; todos los reportes nuevos comienzan pendientes.
- Hasta tres reportes diarios por dispositivo para visitantes; el límite no se aplica a personas autenticadas.
- Actualización del mapa e historial cada 30 segundos mientras la aplicación está abierta.

### Estado del proyecto

- **Backend:** Supabase conectado al proyecto `nkwzoiyzpgodlqaxnlvt`.
- **Edge Function:** `submit-report` desplegada; valida el envío y sube las fotos desde el servidor.
- **Base de datos:** el usuario confirmó que las migraciones `0001` a `0005` se ejecutaron. Las migraciones `0006` y `0007` se añadieron después; confirmar su aplicación en el SQL Editor antes de depender de ellas en otro entorno.
- **Interfaz:** el trabajo actual de carrusel y galería está en el código local y requiere validación en el navegador.
- **Hosting web:** todavía no hay despliegue confirmado en Vercel.
- **Automatización:** `.github/workflows/ci-cd.yml` valida pull requests y pushes a `main`; el despliegue de producción a Vercel se habilita al configurar sus credenciales en GitHub.

## Stack y responsabilidades

| Área | Tecnología | Responsabilidad |
| --- | --- | --- |
| Interfaz | React, TypeScript, Vite | Aplicación web adaptable y compilación |
| Mapa | MapLibre GL JS, OpenFreeMap | Mapa, marcadores y ubicación |
| API / autenticación | Supabase JS | Consultas públicas, inicio de sesión y funciones |
| Base de datos | PostgreSQL, PostGIS | Reportes, estados, ubicación y detección de duplicados |
| Archivos | Supabase Storage | Almacenamiento de imágenes JPEG |
| Backend de envío | Supabase Edge Functions (Deno) | Validación, RPC de creación, cuota de invitados y carga de fotos |
| Hosting previsto | Vercel | Despliegue de la interfaz; pendiente de configurar |

### Flujo del reporte

1. La persona agrega de una a cinco fotos, ubica el daño y completa barrio, dirección y referencia opcional.
2. El navegador comprime las fotos y envía la solicitud a `submit-report`.
3. La función valida los datos, llama a `public.submit_report` y carga las fotos en `report-photos`.
4. El reporte queda en estado `pendiente`; la IA, si se configura, solo aporta una evaluación auxiliar y no decide su publicación.
5. El administrador revisa la evidencia en `/admin` y confirma, rechaza o actualiza el estado.
6. El mapa y el historial reflejan los estados públicos. Los reportes rechazados no se incluyen en `public_reports`.

### Visibilidad y privacidad de fotos

Las imágenes de reportes incluidos en el historial público son visibles para cualquier visitante, incluso cuando el estado aún es `pendiente`. El bucket `report-photos` debe ser público y la vista `public_reports` expone las rutas de foto necesarias para crear las URL. No subir imágenes que contengan información sensible; antes de una difusión amplia se debe definir una política para rostros, placas, moderación y tratamiento de datos personales.

## Requisitos

- Node.js 20 o superior y npm.
- Un proyecto Supabase configurado con las variables de frontend.
- Supabase CLI para desplegar o actualizar la Edge Function.

## Desarrollo local

```powershell
npm ci
npm run dev
```

Vite muestra la dirección local, normalmente `http://localhost:5173`. Comprobaciones disponibles:

```powershell
npm run typecheck
npm run build
```

La cámara y la geolocalización del navegador requieren HTTPS, salvo excepciones de `localhost`. Para probar desde un teléfono se necesita un túnel HTTPS o un entorno de preview desplegado.

### Variables de entorno

Configurar en `.env.local`:

| Variable | Requerida | Uso |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Sí | URL del proyecto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Sí | Clave pública/publishable para el cliente web |
| `VITE_MAP_STYLE` | No | Estilo MapLibre; por defecto usa OpenFreeMap |

`.env.local` está excluido de Git. No incluir nunca `service_role` en el frontend, el README, Vercel client-side envs ni commits. Las variables privadas de Edge Functions se configuran solo en Supabase.

## Supabase

### Migraciones

Para una instalación nueva, ejecutar los archivos de `supabase/migrations` en orden, una sola vez cada uno:

| Archivo | Propósito |
| --- | --- |
| `0001_init.sql` | Ciudades, reportes, PostGIS, vista inicial y bucket de fotos |
| `0002_public_reads_and_realtime.sql` | Lectura pública y publicación para Realtime |
| `0003_admin_workflow.sql` | Tabla de administradores y políticas de gestión |
| `0004_public_history_and_citizen_auth.sql` | Historial público y vínculo opcional con cuenta |
| `0005_neighborhoods_guest_limits_and_moderation.sql` | Barrio/dirección, cuota de invitados y vista administrativa |
| `0006_restore_report_photos_and_admin_permissions.sql` | Reafirma permisos del administrador y configuración de Storage |
| `0007_public_report_photos.sql` | Expone las rutas de imágenes de reportes públicos, incluidos los pendientes |

En un proyecto existente, revisar qué migraciones se aplicaron antes de ejecutar SQL. Las migraciones `0006` y `0007` son cambios posteriores al estado `0001`–`0005` confirmado por el usuario.

### Edge Function

La función `submit-report` ya fue desplegada en el proyecto conectado. Para desplegar una actualización desde la raíz:

```powershell
npx supabase login
npx supabase functions deploy submit-report --project-ref nkwzoiyzpgodlqaxnlvt
```

Docker no es necesario para desplegar esta función. La integración con Anthropic es opcional; requiere configurar `ANTHROPIC_API_KEY` como secreto de función y nunca publica reportes automáticamente.

## Acceso de administración

1. Crear la cuenta desde **Supabase → Authentication → Users**.
2. Autorizar su UUID en `public.admin_users`:

   ```sql
   insert into public.admin_users (user_id)
   values ('UUID_DEL_USUARIO')
   on conflict (user_id) do nothing;
   ```

3. Iniciar sesión en la aplicación. La cuenta autorizada verá **Administrar reportes** y podrá abrir `/admin`.
4. En `/admin`, abrir una tarjeta para ver evidencia y actualizar el estado. El público solo puede consultar.

Las políticas de PostgreSQL, y no solo la interfaz, limitan los cambios de estado a usuarios incluidos en `admin_users`.

## Pruebas manuales recomendadas

- Enviar reporte sin sesión con barrio, dirección, ubicación y una foto; revisar estado `pendiente`.
- Verificar las fotos en la tarjeta y detalle públicos después de aplicar `0007`.
- Probar tres reportes de visitante en un día y comprobar que el siguiente queda limitado; probar autenticado.
- Abrir `/admin` con la cuenta autorizada; recorrer las fotos con miniaturas/flechas y ampliar una imagen.
- Cambiar un reporte pendiente a publicado, luego a en cuadrilla y reparado; comprobar el historial y el mapa.
- Intentar acceder a `/admin` con una cuenta no autorizada y confirmar que no ve ni gestiona reportes.

## CI/CD con GitHub Actions y Vercel

El workflow `.github/workflows/ci-cd.yml` tiene dos trabajos:

- **Validate frontend:** ejecuta `npm ci` y `npm run build` en cada pull request hacia `main` y cada push a `main`. El build incluye el chequeo de TypeScript.
- **Deploy production to Vercel:** después de validar, despliega solamente pushes a `main` (o una ejecución manual desde GitHub Actions sobre `main`). Si faltan credenciales de Vercel, el trabajo informa que omitió el despliegue; la validación de CI sigue funcionando.

Para habilitar CD después de crear el proyecto en Vercel y subir el repositorio:

1. En Vercel, configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en los Environment Variables del proyecto para Production.
2. En GitHub → **Settings → Secrets and variables → Actions**, crea:
   - Secret `VERCEL_TOKEN`: token personal generado desde Vercel.
   - Variable `VERCEL_ORG_ID`: ID de la organización/cuenta de Vercel.
   - Variable `VERCEL_PROJECT_ID`: ID del proyecto Vercel asociado a Huecos BGA.
3. En **Supabase → Authentication → URL Configuration**, configura el dominio de producción y las URLs de retorno necesarias.
4. Después de un push a `main`, Actions ejecutará CI y, si todo pasa y las credenciales están configuradas, hará el despliegue de producción.

El proyecto no requiere que GitHub Actions reciba la clave `service_role`; esta permanece únicamente en el entorno de Supabase. Los pull requests nunca despliegan a producción.

Como control adicional, después de la primera ejecución del workflow, configura una regla de protección para `main`: exigir pull request y el check **Validate frontend** antes de permitir merge; evitar force-pushes.

## Limitaciones conocidas y trabajo previo a producción

- El límite geográfico cargado inicialmente es una aproximación para Bucaramanga; sustituirlo por polígonos oficiales antes de anunciar cobertura municipal o metropolitana.
- Los barrios son texto libre con sugerencias, no un catálogo normalizado ni polígonos oficiales.
- El límite diario por dispositivo es una barrera básica, no antiabuso fuerte; puede evadirse con otro dispositivo o borrando almacenamiento del navegador. Considerar CAPTCHA y rate limiting.
- Las fotos son públicas para reportes visibles. Definir moderación de imágenes, tratamiento de datos personales y pautas para rostros/placas antes de promover el servicio.
- Nominatim público sirve solo para pruebas y tiene límites de uso; elegir un proveedor adecuado antes de producción.
- Evaluar costos de mapas, almacenamiento y cualquier API de visión.
- Aún no están implementados notificaciones push, foto del estado posterior a la reparación ni una política legal publicada.

## Temas sugeridos para GitHub

`bucaramanga` · `civic-tech` · `react` · `typescript` · `vite` · `supabase` · `postgis` · `maplibre` · `road-maintenance`
