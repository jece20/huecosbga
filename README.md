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
- **Base de datos:** el usuario confirmó que las migraciones `0001` a `0005` se ejecutaron. Las migraciones `0006` y `0007` se añadieron después; confirmar su aplicación en el SQL Editor antes de depender de ellas en otro entorno. El diagnóstico confirmó que `spatial_ref_sys` y `st_estimatedextent` pertenecen al rol administrador de la extensión `supabase_admin`; no cambiar su propiedad ni alterar esos objetos sin un procedimiento soportado por Supabase.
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
| `0008_harden_views_and_spatial_rpcs.sql` | Activa las vistas `security_invoker`, define RLS de lectura pública explícita y revoca RPCs PostGIS no usados |

En un proyecto existente, revisar qué migraciones se aplicaron antes de ejecutar SQL. Las migraciones `0006` y `0007` son cambios posteriores al estado `0001`–`0005` confirmado por el usuario.

## Seguridad y Security Advisor

### Dictamen actual

**Estado: adecuado para pruebas controladas del MVP, pero todavía no se debe declarar listo para producción ni “100 % seguro”.** El diseño aplica separación de roles, RLS en tablas de la aplicación y escritura de reportes mediada por una función. Aun así, el último Security Advisor compartido mantiene un error y varias advertencias en objetos administrados por PostGIS/Auth. No se debe confundir un build correcto o un Health Advisor limpio con una aprobación de seguridad.

El intento de migración que recibió `must be owner of table spatial_ref_sys` falló porque los objetos PostGIS pertenecen a `supabase_admin`; no se cambiaron sus propietarios y no se ejecutó una migración 0009. No volver a intentar alterar esos objetos directamente.

### Controles implementados en el diseño

- **RLS en `reports`, `cities` y `admin_users`:** la base filtra filas por rol y política; la interfaz no es la barrera de seguridad.
- **Consulta pública controlada:** el historial se sirve mediante `public_reports`. El último Advisor compartido ya no reportaba las vistas `public_reports` ni `admin_reports` como `SECURITY DEFINER`; verificarlo nuevamente tras cada cambio de esquema.
- **Administración:** la lectura completa y la actualización de estado se condicionan a que `auth.uid()` esté autorizado en `admin_users`. Los privilegios de escritura se limitan a `status` y `repaired_at`.
- **Creación de reportes:** el cliente llama a `submit-report`. La función valida sesión, ubicación, categoría, barrio, dirección y fotos; usa la RPC `submit_report`, limitada a `service_role`, para crear el registro.
- **Archivos:** la función sube JPEG al bucket `report-photos`; no hay permiso de carga anónima directa definido por las migraciones posteriores.
- **Secretos:** `service_role` se usa desde el entorno de la Edge Function y no debe exponerse en React, Vercel client-side variables, GitHub ni README.
- **Validación automatizada disponible:** CI ejecuta `npm ci` y `npm run build`; no es un escaneo de seguridad ni una suite de pruebas de autorización.

### Hallazgos remotos que siguen abiertos

Estado basado en el Security Advisor y el diagnóstico SQL compartidos el 2026-12-22; volver a consultar el panel para conocer el estado actual:

| Hallazgo observado | Lectura del resultado | Estado |
| --- | --- | --- |
| `public.spatial_ref_sys` sin RLS | Tabla de referencia de coordenadas de PostGIS, no tabla de reportes. `anon` y `authenticated` tenían SELECT; RLS aparecía desactivado. | Abierto. El dueño es `supabase_admin`; no alterar directamente. Pedir a Supabase el procedimiento soportado. |
| Tres firmas de `public.st_estimatedextent` ejecutables por `anon` y `authenticated` | Funciones SECURITY DEFINER de PostGIS; el diagnóstico confirmó `EXECUTE = true` para ambos roles. La aplicación no las usa. | Abierto. El dueño es `supabase_admin`; un `REVOKE` desde el rol actual no se ha verificado y no debe afirmarse como aplicado. Consultar a Supabase. |
| PostGIS instalado en `public` | Configuración de esquema de una extensión administrada; no demuestra por sí sola acceso a datos de reportes. | Advertencia abierta. No mover ni reinstalar sin procedimiento y pruebas aprobados por Supabase. |
| Protección de contraseñas filtradas desactivada | Protección de Supabase Auth contra contraseñas comprometidas. | Activar en Dashboard → Authentication → Security / Password Security, si está disponible en el plan. |

Estos resultados no demuestran que los reportes hayan sido modificados o perdidos. Sí significan que el Security Advisor no está limpio y que ciertos objetos de PostGIS siguen expuestos a los roles de API según el diagnóstico. Hasta obtener una vía soportada para corregirlos, registrar la limitación y evitar anunciar el backend como auditado o certificado.

### Riesgos de producto y mitigaciones pendientes

- **Fotos públicas por decisión de producto:** el bucket es público y las imágenes de reportes visibles pueden descargarse sin iniciar sesión. No subir rostros, placas ni información sensible; definir moderación y tratamiento de datos personales antes de difusión.
- **Límite de invitado por `device_id`:** reduce abuso casual, pero se puede evadir cambiando o borrando el identificador. No equivale a CAPTCHA, limitación por IP ni rate limiting robusto.
- **Autenticación administrativa:** la cuenta debe tener contraseña única y fuerte; habilitar protección de contraseñas filtradas y MFA si el plan/configuración lo permite.
- **Cobertura geográfica:** el polígono inicial de Bucaramanga es aproximado y no debe utilizarse como validación oficial de jurisdicción.
- **Supply chain y CI:** el workflow usa Actions referenciadas por tags (`@v4`) y solo compila; falta evaluar pinning por SHA, actualización automatizada y análisis de dependencias.
- **Verificación del entorno:** no se han ejecutado pruebas automatizadas de RLS con roles `anon`, `authenticated` administrador/no administrador ni pruebas de penetración independientes.

### Migración 0008 y verificación real

El archivo `0008_harden_views_and_spatial_rpcs.sql` contiene cambios para:

- Cambia `public_reports` y `admin_reports` a `security_invoker = true`, así Postgres aplica los permisos y RLS de quien consulta.
- Añade una política explícita para lectura pública de reportes visibles (`pendiente`, `publicado`, `en_cuadrilla`, `reparado`); rechazados continúan excluidos.
- Revoca lectura general de la tabla base `reports` y otorga solo las columnas requeridas por las vistas. `ai_verdict`, `device_id` y `reporter_id` no se exponen.
- Conserva la lectura y gestión administrativa con las políticas limitadas por `admin_users`.
- Incluye intentos de revocar `st_estimatedextent`, pero el diagnóstico posterior confirmó que la ejecución sigue permitida y los objetos pertenecen a `supabase_admin`; esa parte **no está corregida**.

El último Advisor compartido ya no mostraba los avisos de las dos vistas, pero no se ha verificado directamente la definición y privilegios actuales de cada vista en la base. Por tanto, registrar esa reducción de avisos como evidencia del Advisor, no como una auditoría integral. Las instrucciones sobre permisos de `st_estimatedextent` en `0008` no deben considerarse efectivas.

La migración `0008` modifica vistas, políticas y privilegios; no pretende cambiar datos. En el proyecto remoto se debe mantener registro de qué scripts se ejecutaron y del resultado. No ejecutar scripts PostGIS que fallen por falta de propiedad ni repetir migraciones con `ALTER TABLE`/`CREATE TRIGGER` sin confirmar primero su estado.

El código de `submit_report` usa `SECURITY DEFINER` de forma intencional para la creación controlada vía Edge Function y las migraciones revocan permisos de `anon`/`authenticated` y conceden ejecución a `service_role`. Confirmar los privilegios efectivos en producción antes de considerar este control verificado. Nunca conceder esta función al cliente.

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
