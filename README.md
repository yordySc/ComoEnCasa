# COMO EN CASA

Aplicación web de reservas con React, TypeScript, Vite, Tailwind CSS y Supabase.

## Configuración de Supabase

1. Crea un proyecto en Supabase.
2. En **SQL Editor**, ejecuta el contenido de `supabase/migrations/202612090001_initial_schema.sql`. La migración crea las tablas, políticas RLS, el bucket de fotografías, la suscripción Realtime y los ambientes iniciales.
3. En **Authentication → Users**, crea la cuenta de la propietaria.
4. Habilita esa cuenta como administradora desde SQL Editor, reemplazando el correo:

   ```sql
   insert into public.admin_users (id)
   select id from auth.users where email = 'propietaria@ejemplo.com'
   on conflict (id) do nothing;
   ```

5. Copia `.env.example` a `.env.local` y completa la URL y la clave pública (publishable/anon) del proyecto:

   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-clave-publica
   ```

   No incluyas una clave `service_role` en el frontend.

6. Instala dependencias y ejecuta el servidor:

   ```bash
   npm install
   npm run dev
   ```

El catálogo y las tarifas se cargan desde PostgreSQL y las fotografías desde Supabase Storage. Los precios iniciales de estadía están vacíos para que la propietaria los configure en `/admin`. Las solicitudes se guardan como pendientes y solo las reservas confirmadas ocupan fechas. Para estadías, el rango ocupa desde el ingreso hasta (sin incluir) la salida.

## Comandos

- `npm run dev`: entorno local.
- `npm run build`: verificación TypeScript y compilación de producción.
- `npm run lint`: lint del proyecto.
