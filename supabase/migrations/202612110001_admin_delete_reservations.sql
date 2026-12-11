-- Permite que la propietaria elimine solicitudes anuladas desde el panel.
create policy "Admins can delete cancelled reservations"
on public.reservations for delete to authenticated
using (public.is_admin() and status = 'cancelled');

grant delete on public.reservations to authenticated;
