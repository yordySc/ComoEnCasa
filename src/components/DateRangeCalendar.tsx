import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { isDateOccupied, rangeHasConflict } from '../lib/booking'
import type { Availability, BookingMode } from '../types'

type Props = {
  roomId: string
  mode: BookingMode
  startDate: string
  endDate: string
  availability: Availability[]
  onChange: (start: string, end: string) => void
}

function localIsoDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function DateRangeCalendar({
  roomId,
  mode,
  startDate,
  endDate,
  availability,
  onChange,
}: Props) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const days = useMemo(() => {
    const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)
    const mondayOffset = (firstDay.getDay() + 6) % 7
    const monthLength = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + 1,
      0,
    ).getDate()
    return [
      ...Array.from({ length: mondayOffset }, () => null),
      ...Array.from({ length: monthLength }, (_, index) => index + 1),
    ]
  }, [visibleMonth])

  const today = localIsoDate(new Date())
  const monthTitle = new Intl.DateTimeFormat('es-BO', {
    month: 'long',
    year: 'numeric',
  }).format(visibleMonth)

  function isDisabled(date: string) {
    if (date < today) return true
    if (mode === 'day' || !startDate || endDate) {
      return isDateOccupied(date, roomId, availability)
    }
    if (date <= startDate) return isDateOccupied(date, roomId, availability)
    return rangeHasConflict(startDate, date, roomId, 'stay', availability)
  }

  function selectDate(date: string) {
    if (mode === 'day') {
      onChange(date, date)
      return
    }
    if (!startDate || endDate || date <= startDate) {
      onChange(date, '')
      return
    }
    onChange(startDate, date)
  }

  return (
    <div className="rounded-2xl border border-[#eee4f1] bg-white p-4">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          aria-label="Mes anterior"
          onClick={() =>
            setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1))
          }
          className="grid size-9 place-items-center rounded-full text-[#693879] transition hover:bg-[#f7eff9]"
        >
          <ChevronLeft size={18} />
        </button>
        <p className="font-semibold capitalize text-[#31243a]">{monthTitle}</p>
        <button
          type="button"
          aria-label="Mes siguiente"
          onClick={() =>
            setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1))
          }
          className="grid size-9 place-items-center rounded-full text-[#693879] transition hover:bg-[#f7eff9]"
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[#96899b]">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((day, index) => (
          <span key={`${day}-${index}`} className="py-2">
            {day}
          </span>
        ))}
        {days.map((day, index) => {
          if (day === null) return <span key={`blank-${index}`} />
          const date = localIsoDate(
            new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day),
          )
          const unavailable = isDisabled(date)
          const selected = date === startDate || (mode === 'stay' && date === endDate)
          const inRange =
            mode === 'stay' && Boolean(startDate && endDate && date > startDate && date < endDate)
          return (
            <button
              key={date}
              type="button"
              disabled={unavailable}
              aria-pressed={selected}
              aria-label={new Intl.DateTimeFormat('es-BO', { dateStyle: 'full' }).format(
                new Date(`${date}T12:00:00`),
              )}
              onClick={() => selectDate(date)}
              className={`aspect-square rounded-xl text-sm transition ${
                selected
                  ? 'bg-[#693879] font-semibold text-white'
                  : inRange
                    ? 'bg-[#ead8ef] text-[#693879]'
                    : unavailable
                      ? 'cursor-not-allowed text-[#c8c0cb] line-through'
                      : 'border border-[#ead8ef] text-[#493950] hover:border-[#693879] hover:bg-[#f8f2fa]'
              }`}
            >
              {day}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-[#8b7d90]">
        {mode === 'stay'
          ? 'Elige el ingreso y luego la salida. La fecha de salida no ocupa esa noche.'
          : 'Elige un día disponible para tu actividad.'}
      </p>
    </div>
  )
}
