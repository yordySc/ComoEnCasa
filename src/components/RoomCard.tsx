import { ArrowUpRight, Users } from 'lucide-react'
import { getRoomPhotoUrl } from '../lib/booking'
import type { BookingMode, Room, RoomPhoto } from '../types'

type Props = {
  room: Room
  photos: RoomPhoto[]
  mode: BookingMode
  onDetails: () => void
  onBook: () => void
}

export function RoomCard({ room, photos, mode, onDetails, onBook }: Props) {
  const photo = photos[0]
  const stayPrices = Object.values(room.pricing.stay_per_person ?? {}).filter(
    (price) => Number.isFinite(price),
  )
  const tariff =
    mode === 'stay'
      ? stayPrices.length
        ? `Desde Bs ${Math.min(...stayPrices)} / noche`
        : 'Consultar tarifa'
      : room.pricing.day_rate_type === 'flat' && room.pricing.day_flat != null
        ? `Bs ${room.pricing.day_flat} / jornada`
        : room.pricing.day_rate_type === 'person' && room.pricing.day_per_person != null
          ? `Bs ${room.pricing.day_per_person} / persona`
          : 'Consultar tarifa'
  const capacity =
    mode === 'day'
      ? `${room.day_capacity_min ?? room.capacity_min}–${room.day_capacity_max ?? room.capacity_max} personas`
      : `Hasta ${room.capacity_max} personas`

  return (
    <article className="group overflow-hidden rounded-[1.7rem] border border-[#eee5f0] bg-white shadow-[0_12px_36px_-28px_rgba(70,34,81,0.42)] transition hover:-translate-y-1 hover:shadow-[0_22px_48px_-30px_rgba(70,34,81,0.42)]">
      <div className="relative h-56 overflow-hidden bg-gradient-to-br from-[#ead8ef] via-[#f5eaf7] to-[#e9d8e6]">
        {photo ? (
          <img
            src={getRoomPhotoUrl(photo.path)}
            alt={photo.alt || room.name}
            className="size-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="grid size-full place-items-center">
            <span className="rounded-full bg-white/70 px-4 py-2 text-sm font-medium text-[#693879]">
              COMO EN CASA
            </span>
          </div>
        )}
        <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#693879]">
          {mode === 'stay' ? 'Alojamiento' : 'Uso por el día'}
        </span>
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-xl font-semibold text-[#31243a]">{room.name}</h3>
            <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-[#817586]">
              {room.description || 'Un ambiente acogedor para compartir y disfrutar.'}
            </p>
          </div>
          <button
            type="button"
            aria-label={`Ver detalles de ${room.name}`}
            onClick={onDetails}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f7eff9] text-[#693879] transition hover:bg-[#693879] hover:text-white"
          >
            <ArrowUpRight size={18} />
          </button>
        </div>
        <div className="mt-4 flex items-center gap-2 text-sm text-[#756a79]">
          <Users size={16} className="text-[#9b67a7]" />
          <span>{capacity}</span>
        </div>
        <div className="mt-5 flex items-center justify-between border-t border-[#f1eaf2] pt-4">
          <span className="text-xs font-medium text-[#9b67a7]">{tariff}</span>
          <button
            type="button"
            onClick={onBook}
            className="rounded-full bg-[#693879] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#552d63]"
          >
            Reservar
          </button>
        </div>
      </div>
    </article>
  )
}
