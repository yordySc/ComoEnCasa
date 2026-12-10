import type { Availability, BookingMode, Room } from '../types'
import { supabase } from './supabase'

export function nightsBetween(start: string, end: string) {
  if (!start || !end) return 0
  const startTime = new Date(`${start}T00:00:00Z`).getTime()
  const endTime = new Date(`${end}T00:00:00Z`).getTime()
  return Math.max(0, Math.round((endTime - startTime) / 86_400_000))
}

export function quoteTotal(room: Room, mode: BookingMode, people: number, nights: number) {
  const pricing = room.pricing

  if (mode === 'day') {
    if (pricing.day_rate_type === 'flat' && pricing.day_flat != null) return pricing.day_flat
    if (pricing.day_rate_type === 'person' && pricing.day_per_person != null) {
      return pricing.day_per_person * people
    }
    return null
  }

  if (nights < 1 || (room.slug === 'casa' && people > room.capacity_max)) return null

  const rates = pricing.stay_per_person ?? {}
  const exactRate = rates[String(people)]
  if (exactRate != null) return exactRate * nights
  if (people > 3 && rates['3'] != null && pricing.stay_extra_person != null) {
    return (rates['3'] + (people - 3) * pricing.stay_extra_person) * nights
  }
  return null
}

export function isDateOccupied(
  date: string,
  roomId: string,
  availability: Availability[],
) {
  return availability.some((entry) => {
    if (entry.room_id !== roomId) return false
    return date >= entry.start_date && date < entry.end_date
  })
}

export function rangeHasConflict(
  start: string,
  end: string,
  roomId: string,
  mode: BookingMode,
  availability: Availability[],
) {
  return availability.some((entry) => {
    if (entry.room_id !== roomId) return false
    if (mode === 'day') {
      return start >= entry.start_date && start < entry.end_date
    }
    const entryEnd = entry.mode === 'day' ? entry.end_date : entry.end_date
    return entry.start_date < end && entryEnd > start
  })
}

export function formatDate(date: string) {
  if (!date) return '—'
  return new Intl.DateTimeFormat('es-BO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

export function getRoomPhotoUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path
  if (!supabase) return ''
  return supabase.storage.from('room-photos').getPublicUrl(path).data.publicUrl
}
