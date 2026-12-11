import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Handshake, House, MessageCircle, MousePointerClick, ShieldCheck, Sparkles, ThumbsUp, Users, X } from 'lucide-react'
import { DateRangeCalendar } from '../components/DateRangeCalendar'
import { getRoomPhotoUrl, nightsBetween, quoteTotal } from '../lib/booking'
import type { Availability, BookingMode, BusinessSettings, Room, RoomPhoto } from '../types'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import headerImage from '../assets/header.jpeg'
import logoImage from '../assets/Logo.png'
import monoambienteImage from '../assets/monoambiente/monoambiente1.png'
import garzonierImage from '../assets/garzonier/garzonier1.png'
import departamentoImage from '../assets/departamento/departamento1.png'
import casaImage from '../assets/casaalquilerestadia/casaalquilerestadia1.jpeg'
import quinchoOneImage from '../assets/quincho+piscina1/quincho+piscina1.jpeg'
import quinchoTwoImage from '../assets/quincho+piscina2/quincho+piscina1.jpeg'

type FormState = { name: string; phone: string; people: number; time: string; notes: string; durationHours: number; cleaningRequested: boolean }
const emptyForm: FormState = { name: '', phone: '', people: 1, time: '', notes: '', durationHours: 4, cleaningRequested: false }
const staticRooms: Room[] = [
  { id: 'garzonier', slug: 'garzonier', name: 'Garzonier', description: 'Un rinc\u00f3n pr\u00e1ctico, \u00edintimo y tranquilo para descansar.', location: '', capacity_min: 1, capacity_max: 3, day_capacity_min: null, day_capacity_max: null, modes: ['stay'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'monoambiente', slug: 'monoambiente', name: 'Monoambiente', description: 'Todo lo que necesitas para una estad\u00eda sencilla y acogedora.', location: '', capacity_min: 1, capacity_max: 3, day_capacity_min: null, day_capacity_max: null, modes: ['stay'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'departamento', slug: 'departamento', name: 'Departamento', description: 'Espacio completo para sentirte en casa desde el primer d\u00eda.', location: '', capacity_min: 1, capacity_max: 3, day_capacity_min: null, day_capacity_max: null, modes: ['stay'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'casa', slug: 'casa', name: 'Casa completa', description: 'Privacidad, amplitud y momentos para compartir en grupo.', location: '', capacity_min: 3, capacity_max: 25, day_capacity_min: 3, day_capacity_max: 25, modes: ['stay', 'day'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'quincho', slug: 'quincho', name: 'Quincho + piscina 1', description: 'El escenario ideal para celebrar, conversar y disfrutar.', location: '', capacity_min: 3, capacity_max: 25, day_capacity_min: 3, day_capacity_max: 25, modes: ['day'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'quincho-2', slug: 'quincho-2', name: 'Quincho + piscina 2', description: 'Un segundo ambiente social para disfrutar en familia o con amigos.', location: '', capacity_min: 3, capacity_max: 25, day_capacity_min: 3, day_capacity_max: 25, modes: ['day'], amenities: [], pricing: {}, active: true, created_at: '' },
]
const initialAvailability: Availability[] = []
const defaultBusinessSettings: BusinessSettings = { id: 1, whatsapp_number: '59176836775', address: '', day_start_time: '08:00', day_end_time: '22:00', day_base_hours: 4, day_base_price: 500, day_extra_hour_price: 50, cleaning_fee: 150, guarantee_amount: 500, advance_percentage: 50, advance_min_hours: 24, advance_non_refundable: true, request_message_note: '', request_message_template: '', updated_at: '' }
const roomImages: Record<string, string> = {
  garzonier: garzonierImage,
  monoambiente: monoambienteImage,
  departamento: departamentoImage,
  casa: casaImage,
  quincho: quinchoOneImage,
  'quincho-2': quinchoTwoImage,
  'quincho-piscina-1': quinchoOneImage,
  'quincho-piscina-2': quinchoTwoImage,
}
const galleryFiles = import.meta.glob('../assets/**/*.{png,jpg,jpeg,mp4,webm,mov}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const galleryFolders: Record<string, string> = {
  garzonier: 'garzonier', monoambiente: 'monoambiente', departamento: 'departamento', casa: 'casaalquilerestadia', quincho: 'quincho+piscina1', 'quincho-2': 'quincho+piscina2', 'quincho-piscina-1': 'quincho+piscina1', 'quincho-piscina-2': 'quincho+piscina2',
}
type GalleryMedia = { url: string; type: 'image' | 'video' }
function roomAssetKey(room: Room) {
  const name = normalizedRoomText(room.name)
  if (name.includes('quincho') && name.includes('2')) return 'quincho-2'
  if (name.includes('quincho') || name.includes('piscina')) return 'quincho'
  return room.slug
}
function getGallery(room: Room, addedPhotos: RoomPhoto[]) {
  const folder = galleryFolders[room.id] ?? galleryFolders[room.slug] ?? galleryFolders[roomAssetKey(room)]
  const originalPhotos: GalleryMedia[] = Object.entries(galleryFiles)
    .filter(([path]) => path.includes(`/assets/${folder}/`))
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([path, url]) => ({ url, type: /\.(mp4|webm|mov)$/i.test(path) ? 'video' as const : 'image' as const }))
  const additionalPhotos: GalleryMedia[] = addedPhotos
    .filter((photo) => photo.room_id === room.id)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((photo) => ({ url: getRoomPhotoUrl(photo.path), type: 'image' as const }))
    .filter((media) => Boolean(media.url))
  return [...originalPhotos, ...additionalPhotos]
}
function formatSelection(date: string) { return date ? new Intl.DateTimeFormat('es-BO', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)) : 'Por definir' }
function formatBs(amount: number) { return `Bs ${new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 }).format(amount)}` }
function formatWhatsAppNumber(value: string) { const digits = value.replace(/\D/g, ''); return digits.startsWith('591') || digits.length !== 8 ? digits : `591${digits}` }
function isUuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
function normalizedRoomText(value: string) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() }
function reservationPrice(room: Room, mode: BookingMode, people: number, start: string, end: string) {
  if (mode === 'stay') {
    if (people < 4) return 'Consultar por WhatsApp (menos de 4 personas)'
    return formatBs(120 * people * nightsBetween(start, end)) + ' (120 Bs por persona/noche)'
  }
  const total = quoteTotal(room, mode, people, 1)
  return total == null ? 'Consultar por WhatsApp' : formatBs(total)
}
function dayEstimate(settings: BusinessSettings, hours: number, cleaning: boolean) {
  const total = settings.day_base_price + Math.max(0, hours - settings.day_base_hours) * settings.day_extra_hour_price + (cleaning ? settings.cleaning_fee : 0)
  return formatBs(total)
}
function bookingEstimate(room: Room, mode: BookingMode, form: FormState, start: string, end: string, settings: BusinessSettings) {
  if (mode === 'day') return dayEstimate(settings, form.durationHours, form.cleaningRequested)
  if (form.people < 4) return 'Consultar por WhatsApp (menos de 4 personas)'
  return reservationPrice(room, mode, form.people, start, end)
}
function mapsPreviewUrl(location: string) {
  try {
    const parsed = new URL(location)
    const query = parsed.searchParams.get('q') || parsed.searchParams.get('query') || location
    return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed&hl=es`
  } catch {
    return `https://www.google.com/maps?q=${encodeURIComponent(location)}&output=embed&hl=es`
  }
}

function whatsappMessageClean(room: Room, mode: BookingMode, form: FormState, start: string, end: string, code?: string) {
  const accent = { a: String.fromCodePoint(0xe1), i: String.fromCodePoint(0xed), o: String.fromCodePoint(0xf3), u: String.fromCodePoint(0xfa), n: String.fromCodePoint(0xf1) }
  const emoji = { home: String.fromCodePoint(0x1f3e1), clipboard: String.fromCodePoint(0x1f4cb), code: String.fromCodePoint(0x1f522), house: String.fromCodePoint(0x1f3e0), pin: String.fromCodePoint(0x1f4cd), calendar: String.fromCodePoint(0x1f4c5), people: String.fromCodePoint(0x1f465), clock: String.fromCodePoint(0x23f0), money: String.fromCodePoint(0x1f4b0), person: String.fromCodePoint(0x1f464), phone: String.fromCodePoint(0x1f4f1), note: String.fromCodePoint(0x1f4dd), warning: String.fromCodePoint(0x26a0, 0xfe0f) }
  const lines = [
    `${emoji.home} *COMO EN CASA*`,
    `${emoji.clipboard} *Nueva solicitud de reserva*`,
    '',
    code ? `${emoji.code} *C${accent.o}digo:* ${code}` : '',
    `${emoji.house} *Ambiente:* ${room.name}`,
    `${emoji.clipboard} *Modalidad:* ${mode === 'stay' ? `Estad${accent.i}a` : `${accent.a}rea social por el d${accent.i}a`}`,
    room.location ? `${emoji.pin} *Ubicaci${accent.o}n:*\n${room.location}` : '',
    '',
    `${emoji.calendar} *Fechas:* ${formatSelection(start)}${mode === 'stay' ? ` hasta ${formatSelection(end)}` : ''}`,
    `${emoji.people} *Personas:* ${form.people}`,
    form.time ? `${emoji.clock} *Hora aproximada:* ${form.time}` : `${emoji.clock} *Hora de llegada:* Por coordinar`,
    `${emoji.money} *Monto estimado:* ${reservationPrice(room, mode, form.people, start, end)}`,
    '',
    `${emoji.person} *Nombre:* ${form.name.trim()}`,
    `${emoji.phone} *Tel${String.fromCodePoint(0xe9)}fono:* ${form.phone.trim()}`,
    form.notes.trim() ? `${emoji.note} *Notas:* ${form.notes.trim()}` : '',
    '',
    `${emoji.warning} *Importante:* Esta solicitud queda pendiente de revisi${accent.o}n. La reserva solo se confirma cuando la propietaria la aprueba.`,
  ]
  return lines.filter(Boolean).join('\n')
}
function whatsappMessageSafe(room: Room, mode: BookingMode, form: FormState, start: string, end: string, code?: string, settings: BusinessSettings = defaultBusinessSettings) {
  const acute = { a: String.fromCodePoint(0xe1), i: String.fromCodePoint(0xed), o: String.fromCodePoint(0xf3), e: String.fromCodePoint(0xe9), n: String.fromCodePoint(0xf1) }
  const rules = room.rules?.trim() || (mode === 'day' ? `Horario disponible: ${settings.day_start_time} a ${settings.day_end_time}. ${settings.day_base_hours} horas por Bs ${settings.day_base_price}; cada hora adicional suma Bs ${settings.day_extra_hour_price}. Limpieza opcional: Bs ${settings.cleaning_fee}. Garantía: Bs ${settings.guarantee_amount}. Anticipo: ${settings.advance_percentage}% con ${settings.advance_min_hours} horas de anticipación${settings.advance_non_refundable ? '; no reembolsable.' : '.'}` : '')
  if (settings.request_message_template.trim()) {
    const values: Record<string, string> = {
      codigo: code ?? 'pendiente', ambiente: room.name, modalidad: mode === 'stay' ? `Estad${acute.i}a` : `${acute.a}rea social por el d${acute.i}`,
      ubicacion: room.location || 'Por enviar', fechas: `${formatSelection(start)}${mode === 'stay' ? ` hasta ${formatSelection(end)}` : ''}`,
      personas: String(form.people), hora: form.time || 'Por coordinar', monto: bookingEstimate(room, mode, form, start, end, settings), duracion: mode === 'day' ? `${form.durationHours} horas` : 'No aplica', limpieza: mode === 'day' ? (form.cleaningRequested ? `Sí - Bs ${settings.cleaning_fee}` : 'No') : 'No aplica',
      nombre: form.name.trim(), telefono: form.phone.trim(), notas: form.notes.trim() || 'Sin notas', reglas: rules, mensaje: settings.request_message_note.trim(),
    }
    return settings.request_message_template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, key: string) => values[key.toLowerCase()] ?? '')
  }
  const lines = [
    '*COMO EN CASA*',
    '*NUEVA SOLICITUD DE RESERVA*',
    '',
    '------------------------------',
    code ? `*C${acute.o}digo:* ${code}` : '',
    `*Ambiente:* ${room.name}`,
    `*Modalidad:* ${mode === 'stay' ? `Estad${acute.i}a` : `${acute.a}rea social por el d${acute.i}a`}`,
    room.location ? `*Ubicaci${acute.o}n en Google Maps:*\n${room.location}` : '',
    '',
    `*Fechas:* ${formatSelection(start)}${mode === 'stay' ? ` hasta ${formatSelection(end)}` : ''}`,
    `*Personas:* ${form.people}`,
    form.time ? `*Hora aproximada de llegada:* ${form.time}` : '*Hora de llegada:* Por coordinar',
    `*Monto estimado:* ${bookingEstimate(room, mode, form, start, end, settings)}`,
    ...(mode === 'day' ? [`*Duración:* ${form.durationHours} horas`, `*Limpieza:* ${form.cleaningRequested ? `Sí - Bs ${settings.cleaning_fee}` : 'No'}`] : []),
    ...(mode === 'day' ? [
      '',
      `*Reglas del área social:* ${settings.day_base_hours} horas por Bs ${settings.day_base_price}; desde la hora ${settings.day_extra_hour_price} Bs adicionales por hora.`,
      `Horario disponible: ${settings.day_start_time} a ${settings.day_end_time}. Garantía: Bs ${settings.guarantee_amount}. Limpieza opcional: Bs ${settings.cleaning_fee}.`,
      `La reserva se confirma con ${settings.advance_percentage}% de anticipo con ${settings.advance_min_hours} horas de anticipación${settings.advance_non_refundable ? '; el anticipo no es reembolsable.' : '.'}`,
    ] : []),
    '',
    `*Nombre:* ${form.name.trim()}`,
    `*Tel${acute.e}fono:* ${form.phone.trim()}`,
    form.notes.trim() ? `*Notas:* ${form.notes.trim()}` : '',
    settings.request_message_note.trim() ? `*Mensaje:* ${settings.request_message_note.trim()}` : '',
    '',
    `*Importante:* Esta solicitud queda pendiente de revisi${acute.o}n. La reserva solo se confirma cuando la propietaria la aprueba.`,
  ]
  return lines.filter(Boolean).join('\n')
}
function normalizeWhatsAppText(value: string) {
  const replacements: [string, string][] = [
    [String.fromCharCode(0xc3, 0xa1), String.fromCodePoint(0xe1)],
    [String.fromCharCode(0xc3, 0xa9), String.fromCodePoint(0xe9)],
    [String.fromCharCode(0xc3, 0xad), String.fromCodePoint(0xed)],
    [String.fromCharCode(0xc3, 0xb3), String.fromCodePoint(0xf3)],
    [String.fromCharCode(0xc3, 0xba), String.fromCodePoint(0xfa)],
    [String.fromCharCode(0xc3, 0xb1), String.fromCodePoint(0xf1)],
  ]
  return replacements.reduce((text, [bad, good]) => text.split(bad).join(good), value)
}
function whatsappMessage(room: Room, mode: BookingMode, form: FormState, start: string, end: string, code?: string, settings: BusinessSettings = defaultBusinessSettings) {
  void whatsappMessageClean
  return normalizeWhatsAppText(whatsappMessageSafe(room, mode, form, start, end, code, settings))
  const emoji = {
    home: String.fromCodePoint(0x1f3e1), mail: String.fromCodePoint(0x1f4e9), code: String.fromCodePoint(0x1f522),
    house: String.fromCodePoint(0x1f3e0), clipboard: String.fromCodePoint(0x1f4cb), pin: String.fromCodePoint(0x1f4cd),
    calendar: String.fromCodePoint(0x1f5d3, 0xfe0f), people: String.fromCodePoint(0x1f465), clock: String.fromCodePoint(0x1f552),
    money: String.fromCodePoint(0x1f4b0), person: String.fromCodePoint(0x1f464), phone: String.fromCodePoint(0x1f4f1),
    note: String.fromCodePoint(0x1f4dd), warning: String.fromCodePoint(0x26a0, 0xfe0f),
  }
  const lines = [
    `${emoji.home} *COMO EN CASA*`,
    `${emoji.mail} *Nueva solicitud de reserva*`,
    '━━━━━━━━━━━━━━━━━━━━',
    '',
    code ? `${emoji.code} *Código:* ${code}` : '',
    `${emoji.house} *Ambiente:* ${room.name}`,
    `${emoji.clipboard} *Modalidad:* ${mode === 'stay' ? 'Estadía' : 'Área social por el día'}`,
    room.location ? `${emoji.pin} *Ubicación en Google Maps:*\\n${room.location}` : '',
    `${emoji.calendar} *Fecha${mode === 'stay' ? 's' : ''}:* ${formatSelection(start)}${mode === 'stay' ? ` hasta ${formatSelection(end)}` : ''}`,
    `${emoji.people} *Personas:* ${form.people}`,
    form.time ? `${emoji.clock} *Hora aproximada de llegada:* ${form.time}` : `${emoji.clock} *Hora de llegada:* Por coordinar`,
    `${emoji.money} *Monto estimado:* ${reservationPrice(room, mode, form.people, start, end)}`,
    `${emoji.person} *Nombre:* ${form.name.trim()}`,
    `${emoji.phone} *Teléfono / WhatsApp:* ${form.phone.trim()}`,
    form.notes.trim() ? `${emoji.note} *Notas:* ${form.notes.trim()}` : '',
    '',
    `${emoji.warning} *Importante:* Esta solicitud queda pendiente de revisión. La reserva solo se confirma cuando la propietaria la aprueba.`,
  ]
  return lines.filter(Boolean).join('\n')
}
function SubmitConfirmationModal({ room, mode, startDate, endDate, people, onCancel, onConfirm }: { room: Room; mode: BookingMode; startDate: string; endDate: string; people: number; onCancel: () => void; onConfirm: () => void }) {
  return <div className="submit-confirm-overlay" role="dialog" aria-modal="true" aria-labelledby="submit-confirm-title"><div className="submit-confirm-modal"><div className="submit-confirm-icon">?</div><span className="eyebrow">Última revisión</span><h2 id="submit-confirm-title">¿Confirmar solicitud?</h2><p>Verifica que los datos principales estén correctos antes de enviarla.</p><div className="submit-confirm-summary"><strong>{room.name}</strong><span>{mode === 'stay' ? 'Estadía' : 'Área social por el día'}</span><span>{formatSelection(startDate)}{mode === 'stay' ? ` hasta ${formatSelection(endDate)}` : ''}</span><span>{people} {people === 1 ? 'persona' : 'personas'}</span></div><p className="submit-confirm-note">Enviar la solicitud no confirma la reserva. La propietaria revisará disponibilidad y te contactará para aprobarla.</p><div className="submit-confirm-actions"><button type="button" className="secondary-button" onClick={onCancel}>Revisar datos</button><button type="button" className="primary-button" onClick={onConfirm}>Confirmar y enviar <ArrowRight size={16} /></button></div></div></div>
}

export function PublicPage() {
  const [rooms, setRooms] = useState<Room[]>(staticRooms)
  const [businessSettings, setBusinessSettings] = useState<BusinessSettings>(defaultBusinessSettings)
  const [availability, setAvailability] = useState<Availability[]>(initialAvailability)
  const [addedPhotos, setAddedPhotos] = useState<RoomPhoto[]>([])
  const [mode, setMode] = useState<BookingMode>('stay'); const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const [startDate, setStartDate] = useState(''); const [endDate, setEndDate] = useState(''); const [form, setForm] = useState<FormState>(emptyForm); const [submitted, setSubmitted] = useState(false); const [confirmSubmit, setConfirmSubmit] = useState(false); const [error, setError] = useState(''); const [galleryRoom, setGalleryRoom] = useState<Room | null>(null); const [galleryIndex, setGalleryIndex] = useState(0)
  useEffect(() => {
    const summary = document.querySelector<HTMLElement>('.submit-confirm-summary')
    if (summary && selectedRoom) {
      summary.querySelector('.confirm-price')?.remove()
      const price = document.createElement('div')
      price.className = 'confirm-price'
      price.innerHTML = `<small>Monto estimado</small><b>${bookingEstimate(selectedRoom, mode, form, startDate, endDate, businessSettings)}</b>`
      summary.append(price)
    }
  }, [confirmSubmit, selectedRoom, mode, form, startDate, endDate, businessSettings])
  useEffect(() => {
    const contactButton = document.querySelector<HTMLAnchorElement>('.header-contact')
    if (contactButton) {
      contactButton.href = `https://wa.me/${formatWhatsAppNumber(businessSettings.whatsapp_number)}?text=Hola%2C%20quiero%20consultar%20sobre%20una%20reserva%20en%20Como%20en%20Casa.`
      contactButton.target = '_blank'
      contactButton.rel = 'noreferrer'
    }
    const socialHint = document.querySelector<HTMLElement>('#social .social-hint')
    if (socialHint?.parentElement) {
      socialHint.parentElement.querySelector('.social-rules-card')?.remove()
      const rulesCard = document.createElement('div')
      rulesCard.className = 'social-rules-card'
      rulesCard.innerHTML = `<strong>Información importante de los quinchos</strong><div class="rules-grid"><span><b>Capacidad</b>3 a 25 personas</span><span><b>Horario</b>${businessSettings.day_start_time} a ${businessSettings.day_end_time}</span><span><b>Tarifa base</b>${businessSettings.day_base_hours} horas por Bs ${businessSettings.day_base_price}</span><span><b>Hora adicional</b>Desde la quinta hora: Bs ${businessSettings.day_extra_hour_price} por hora</span><span><b>Limpieza</b>Opcional: Bs ${businessSettings.cleaning_fee}. No se cobra si el ambiente se entrega limpio y en las mismas condiciones.</span><span><b>Garantía</b>Bs ${businessSettings.guarantee_amount}. Se devuelve al finalizar si el ambiente se entrega en buenas condiciones.</span><span><b>Confirmación</b>${businessSettings.advance_percentage}% de anticipo con al menos ${businessSettings.advance_min_hours} horas de anticipación.</span><span><b>Importante</b>La actividad termina a las ${businessSettings.day_end_time} por tratarse de una zona residencial. ${businessSettings.advance_non_refundable ? 'El anticipo no es reembolsable.' : ''}</span></div>`
      socialHint.parentElement.insertBefore(rulesCard, socialHint.nextSibling)
    }
    const bookingInputs = Array.from(document.querySelectorAll<HTMLInputElement>('.booking-panel input'))
    const phoneInput = bookingInputs.find((input) => input.parentElement?.textContent?.includes('Tel'))
    if (phoneInput) {
      phoneInput.type = 'tel'
      phoneInput.inputMode = 'tel'
      phoneInput.placeholder = 'Ej. 76836775'
      phoneInput.title = 'Coloca un número de WhatsApp válido de 8 dígitos'
      if (!phoneInput.dataset.exampleReady) {
        const phoneHelp = document.createElement('small')
        phoneHelp.className = 'field-example'
        phoneHelp.textContent = 'Ejemplo: 76836775 · te contactaremos por WhatsApp.'
        phoneInput.insertAdjacentElement('afterend', phoneHelp)
        phoneInput.dataset.exampleReady = 'true'
      }
    }
    const timeInput = document.querySelector<HTMLInputElement>('.booking-panel input[type="time"]')
    if (timeInput) {
      timeInput.step = '900'
      timeInput.title = 'Selecciona una hora aproximada entre 12:00 y 22:00'
      const helper = timeInput.parentElement?.querySelector<HTMLElement>('.capacity-help')
      if (helper) helper.textContent = 'Selecciona entre 12:00 y 22:00 · hora aproximada'
    }
    const formGrid = document.querySelector<HTMLElement>('.booking-panel .form-grid')
    const existingDayOptions = formGrid?.querySelector<HTMLElement>('.day-options')
    if (mode === 'day' && formGrid && !existingDayOptions) {
      const options = document.createElement('div')
      options.className = 'day-options'
      options.innerHTML = '<label>Horas de uso <span>*</span><select class="day-duration-input"><option value="4">4 horas</option><option value="5">5 horas</option><option value="6">6 horas</option><option value="7">7 horas</option><option value="8">8 horas</option><option value="9">9 horas</option><option value="10">10 horas</option><option value="11">11 horas</option><option value="12">12 horas</option><option value="13">13 horas</option><option value="14">14 horas</option></select><small class="capacity-help">Base: 4 horas por Bs 500. Cada hora adicional suma Bs 50.</small></label><label class="day-cleaning-option"><span class="cleaning-title">Servicio de limpieza</span><small>Opcional · Bs 150</small><span class="cleaning-toggle"><input type="checkbox" class="day-cleaning-input" /><i aria-hidden="true"></i><b>Solicitar limpieza</b></span></label>'
      formGrid.append(options)
      options.querySelector<HTMLSelectElement>('.day-duration-input')?.addEventListener('change', (event) => setForm((current) => ({ ...current, durationHours: Number((event.target as HTMLSelectElement).value) })))
      options.querySelector<HTMLInputElement>('.day-cleaning-input')?.addEventListener('change', (event) => setForm((current) => ({ ...current, cleaningRequested: (event.target as HTMLInputElement).checked })))
    }
    if (mode !== 'day') existingDayOptions?.remove()
    const durationInput = document.querySelector<HTMLSelectElement>('.day-duration-input')
    const cleaningInput = document.querySelector<HTMLInputElement>('.day-cleaning-input')
    if (durationInput) durationInput.value = String(form.durationHours)
    if (cleaningInput) cleaningInput.checked = form.cleaningRequested
    const timeInputForDay = document.querySelector<HTMLInputElement>('.booking-panel input[type="time"]')
    const timeLabel = timeInputForDay?.parentElement
    const timeHelp = timeLabel?.querySelector<HTMLElement>('.capacity-help')
    if (timeInputForDay && mode === 'day') { timeInputForDay.step = '3600'; timeInputForDay.min = '08:00'; timeInputForDay.max = `${Math.max(8, 22 - form.durationHours).toString().padStart(2, '0')}:00`; timeInputForDay.title = 'Elige la hora de inicio en intervalos de una hora. La actividad debe terminar antes de las 22:00.'; if (timeHelp) timeHelp.textContent = `Inicio por hora: 08:00 a ${timeInputForDay.max}. Debe terminar a las 22:00.`; if (timeLabel?.firstChild) timeLabel.firstChild.textContent = 'Hora de inicio '; }
    const locationNodes = Array.from(document.querySelectorAll<HTMLElement>('.room-location'))
    locationNodes.forEach((node) => {
      if (node.dataset.locationReady) return
      const rawLocation = node.textContent?.trim() ?? ''
      const url = rawLocation.slice(rawLocation.indexOf('http')).trim()
      if (!url) return
      node.dataset.locationReady = 'true'
      node.textContent = ''
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'room-location-button'
      button.innerHTML = '<span>📍 Ver ubicación</span><span class="room-location-arrow" aria-hidden="true"></span>'
      const preview = document.createElement('div')
      preview.className = 'room-location-preview'
      preview.innerHTML = `<iframe title="Vista previa de la ubicación" loading="lazy" src="${mapsPreviewUrl(url)}"></iframe><a href="${url}" target="_blank" rel="noreferrer">Abrir en Google Maps ↗</a>`
      button.addEventListener('click', () => {
        const open = preview.classList.toggle('visible')
        button.classList.toggle('open', open)
      })
      node.append(button, preview)
    })
  }, [rooms, selectedRoom, businessSettings, mode, form])
  useEffect(() => {
    const submitButton = document.querySelector<HTMLElement>('.booking-panel .submit-button')
    if (!submitButton || !selectedRoom) return
    let estimate = document.querySelector<HTMLElement>('.live-estimate')
    if (!estimate) {
      estimate = document.createElement('div')
      estimate.className = 'live-estimate'
      submitButton.parentElement?.insertBefore(estimate, submitButton)
    }
    const nights = mode === 'stay' && startDate && endDate ? nightsBetween(startDate, endDate) : 0
    estimate.innerHTML = `<span>Estimación actual</span><strong>${bookingEstimate(selectedRoom, mode, form, startDate, endDate, businessSettings)}</strong><small>${mode === 'day' ? `${form.durationHours} horas${form.cleaningRequested ? ' + limpieza' : ''}` : `${form.people} ${form.people === 1 ? 'persona' : 'personas'}${nights ? ` · ${nights} ${nights === 1 ? 'noche' : 'noches'}` : ''}`}</small>`
  }, [selectedRoom, mode, form, startDate, endDate, businessSettings])
  useEffect(() => {
    const phoneInput = document.querySelector<HTMLInputElement>('.booking-panel input[type="tel"]')
    if (phoneInput) phoneInput.title = 'Coloca un número de WhatsApp válido de 8 dígitos'
    const timeInput = document.querySelector<HTMLInputElement>('.booking-panel input[type="time"]')
    const helper = timeInput?.parentElement?.querySelector<HTMLElement>('.capacity-help')
    if (helper) helper.textContent = 'Horario aproximado - elige entre 12:00 y 22:00'
  }, [selectedRoom])
  function chooseMode(nextMode: BookingMode) { setMode(nextMode); setSelectedRoom(null); setStartDate(''); setEndDate(''); setSubmitted(false) }
  function chooseRoom(room: Room) { setSelectedRoom(room); setStartDate(''); setEndDate(''); setError(''); setSubmitted(false); window.setTimeout(() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120) }
  function openGallery(room: Room) { setGalleryRoom(room); setGalleryIndex(0) }
  const minPeople = selectedRoom ? (mode === 'day' ? selectedRoom.day_capacity_min ?? selectedRoom.capacity_min : selectedRoom.capacity_min) : 1
  const maxPeople = selectedRoom ? (mode === 'day' ? selectedRoom.day_capacity_max ?? selectedRoom.capacity_max : selectedRoom.capacity_max) : 25
  const arrivalMin = mode === 'stay' ? '12:00' : '08:00'
  const arrivalMax = '22:00'
  const latestDayStart = mode === 'day' ? `${Math.max(8, 22 - form.durationHours).toString().padStart(2, '0')}:00` : arrivalMax

  const socialRooms = useMemo(() => {
    const first = rooms.find((room) => normalizedRoomText(room.name).includes('quincho') && normalizedRoomText(room.name).includes('1')) ?? rooms.find((room) => room.slug === 'quincho') ?? staticRooms.find((room) => room.slug === 'quincho')!
    const second = rooms.find((room) => normalizedRoomText(room.name).includes('quincho') && normalizedRoomText(room.name).includes('2')) ?? rooms.find((room) => room.slug === 'quincho-2' || room.slug === 'piscina') ?? staticRooms.find((room) => room.slug === 'quincho-2') ?? first
    return [
      { ...first, name: 'Quincho + piscina 1' },
      { ...second, name: 'Quincho + piscina 2' },
    ]
  }, [rooms])
  useEffect(() => {
    const socialInfoBlocks = Array.from(document.querySelectorAll<HTMLElement>('#social .room-info > div:first-child'))
    socialRooms.forEach((room, index) => {
      const block = socialInfoBlocks[index]
      if (!block || !room.location || block.querySelector('.room-location')) return
      const location = document.createElement('small')
      location.className = 'room-location'
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'room-location-button'
      button.innerHTML = '<span>📍 Ver ubicación</span><span class="room-location-arrow" aria-hidden="true"></span>'
      const preview = document.createElement('div')
      preview.className = 'room-location-preview'
      preview.innerHTML = `<iframe title="Vista previa de la ubicación" loading="lazy" src="${mapsPreviewUrl(room.location)}"></iframe><a href="${room.location}" target="_blank" rel="noreferrer">Abrir en Google Maps ↗</a>`
      button.addEventListener('click', () => { const open = preview.classList.toggle('visible'); button.classList.toggle('open', open) })
      location.append(button, preview)
      block.append(location)
    })
  }, [socialRooms])

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return
    let active = true
    Promise.all([
      supabase.from('rooms').select('id,slug,name,description,location,capacity_min,capacity_max,day_capacity_min,day_capacity_max,modes,amenities,pricing,active,created_at').eq('active', true).order('name'),
      supabase.from('public_availability').select('*'),
      supabase.from('room_photos').select('*').order('sort_order'),
      supabase.from('business_settings').select('*').eq('id', 1).maybeSingle(),
    ]).then(([roomsResult, availabilityResult, photosResult, settingsResult]) => {
      if (!active) return
      if (!roomsResult.error && roomsResult.data?.length) setRooms(roomsResult.data)
      if (!availabilityResult.error) setAvailability(availabilityResult.data ?? [])
      if (!photosResult.error) setAddedPhotos(photosResult.data ?? [])
      if (!settingsResult.error && settingsResult.data) setBusinessSettings({ ...defaultBusinessSettings, ...settingsResult.data })
    })
    return () => { active = false }
  }, [])

  function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setConfirmSubmit(true)
  }
  async function processBooking() {
    if (!selectedRoom || !startDate || (mode === 'stay' && !endDate)) return setError('Selecciona un ambiente y las fechas de tu visita.')
    if (mode === 'stay' && endDate <= startDate) return setError('La salida debe ser posterior al ingreso.')
    if (!form.name.trim() || !form.phone.trim()) return setError('Completa tu nombre, teléfono y cantidad de personas.')
    if (form.people < minPeople || form.people > maxPeople) return setError(`La cantidad de personas debe estar entre ${minPeople} y ${maxPeople}.`)
    if (form.time && (form.time < arrivalMin || form.time > latestDayStart)) return setError(`La hora de inicio debe estar entre ${arrivalMin} y ${latestDayStart} para terminar a las 22:00.`)

    let reservationRoomId = selectedRoom.id
    if (supabase && isSupabaseConfigured && !isUuid(reservationRoomId)) {
      const lookup = await supabase.from('rooms').select('id,slug,name').eq('active', true)
      const wanted = normalizedRoomText(selectedRoom.name)
      const matched = lookup.data?.find((room) => room.slug === selectedRoom.slug || normalizedRoomText(room.name) === wanted || (wanted.includes('1') && normalizedRoomText(room.name).includes('quincho') && normalizedRoomText(room.name).includes('1')) || (wanted.includes('2') && normalizedRoomText(room.name).includes('quincho') && normalizedRoomText(room.name).includes('2')))
      if (lookup.error || !matched?.id) return setError('No se encontró el ID real de este ambiente en Supabase. Verifica que el ambiente esté activo y guardado desde el panel admin.')
      reservationRoomId = matched.id
    }
    const reservationEndDate = mode === 'day' ? startDate : endDate
    const reservationNotes = [form.notes.trim(), mode === 'day' ? `Duración solicitada: ${form.durationHours} horas.` : '', mode === 'day' ? `Servicio de limpieza: ${form.cleaningRequested ? 'Sí' : 'No'}.` : ''].filter(Boolean).join(' ')
    const reservationPayload = {
      customer_name: form.name.trim(),
      customer_phone: form.phone.trim(),
      room_id: reservationRoomId,
      mode,
      start_date: startDate,
      end_date: reservationEndDate,
      people_count: form.people,
      entry_time: form.time || null,
      notes: reservationNotes,
      estimated_total: null,
    }
    let code = 'pendiente'
    if (supabase && isSupabaseConfigured) {
      const result = await supabase.rpc('submit_public_reservation', {
        reservation_customer_name: form.name.trim(),
        reservation_customer_phone: form.phone.trim(),
        reservation_room_id: reservationRoomId,
        reservation_mode: mode,
        reservation_start_date: startDate,
        reservation_end_date: reservationEndDate,
        reservation_people_count: form.people,
        reservation_entry_time: form.time || null,
        reservation_notes: reservationNotes,
      })
      if (result.error?.code === 'PGRST202') {
        const fallback = await supabase.from('reservations').insert(reservationPayload)
        if (fallback.error) return setError(fallback.error.message)
      } else if (result.error) {
        return setError(result.error.message)
      } else {
        code = result.data?.[0]?.code ?? 'pendiente'
      }
      const message = whatsappMessage(selectedRoom, mode, form, startDate, reservationEndDate, code, businessSettings); /*
        '🏡 *COMO EN CASA*',
        '📩 *Nueva solicitud de reserva*',
        '',
        `🔖 *Código:* ${code}`,
        `🏠 *Ambiente:* ${selectedRoom.name}`,
        selectedRoom.location ? `📍 *Ubicación:* ${selectedRoom.location}` : '',
        `🗓️ *Fechas:* ${formatSelection(startDate)}${mode === 'stay' ? ` hasta ${formatSelection(endDate)}` : ''}`,
        `👥 *Personas:* ${form.people}`,
        form.time ? `🕒 *Hora aproximada:* ${form.time}` : '',
        `💰 *Monto estimado:* ${reservationPrice(selectedRoom, mode, form.people, startDate, reservationEndDate)}`,
        `👤 *Nombre:* ${form.name.trim()}`,
        `📱 *Teléfono:* ${form.phone.trim()}`,
        form.notes.trim() ? `📝 *Notas:* ${form.notes.trim()}` : '',
        '',
        '⚠️ *Importante:* Esta solicitud queda pendiente de revisión. La reserva solo se confirma cuando la propietaria la aprueba.',
      */
      window.open(`https://wa.me/${formatWhatsAppNumber(businessSettings.whatsapp_number)}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
      setSubmitted(true)
      return
    }

    const message = whatsappMessage(selectedRoom, mode, form, startDate, startDate, undefined, businessSettings); /*
      '🏡 *COMO EN CASA*',
      '📩 *Nueva solicitud de reserva*',
      '',
      `🏠 *Ambiente:* ${selectedRoom.name}`,
      selectedRoom.location ? `📍 *Ubicación:* ${selectedRoom.location}` : '',
      `🗓️ *Fecha:* ${formatSelection(startDate)}`,
      `👥 *Personas:* ${form.people}`,
      `👤 *Nombre:* ${form.name.trim()}`,
      `📱 *Teléfono:* ${form.phone.trim()}`,
      '',
      '⚠️ *Importante:* Esta solicitud queda pendiente de revisión.',
    */
    window.open(`https://wa.me/${formatWhatsAppNumber(businessSettings.whatsapp_number)}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
    setSubmitted(true)
  }
  return <div className={`site-shell ${selectedRoom ? "has-selection" : ""}`}>{confirmSubmit && selectedRoom && <SubmitConfirmationModal room={selectedRoom} mode={mode} startDate={startDate} endDate={endDate} people={form.people} onCancel={() => setConfirmSubmit(false)} onConfirm={() => { setConfirmSubmit(false); void processBooking() }} />}
    <header className="site-header"><a className="brand" href="#inicio" aria-label="Como en Casa, inicio"><img className="brand-logo" src={logoImage} alt="Como en Casa" /><span><strong>COMO EN CASA</strong><small>Descanso que se siente</small></span></a><nav className="main-nav"><a href="#hospedaje">Hospedaje</a><a href="#social">&Aacute;rea social</a><a href="#reserva">Reservar</a></nav><div className="header-socials" aria-label="Redes sociales"><a href="https://www.facebook.com/profile.php?id=61591566301733" target="_blank" rel="noreferrer" aria-label="Facebook"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3c-3.3 0-5 1.9-5 5v3H6v4h3v6h4v-6h3l1-4h-4V9c0-.7.3-1 1-1Z" /></svg></a><a href="https://www.instagram.com/comoencasatja/" target="_blank" rel="noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" /></svg></a><a href="https://www.tiktok.com/@comoencasatarija?is_from_webapp=1&sender_device=pc" target="_blank" rel="noreferrer" aria-label="TikTok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v11.2a4.8 4.8 0 1 1-4-4.7v3.2a1.7 1.7 0 1 0 1 1.5V3h3c.4 2 1.5 3.1 3.5 3.6v3.1A7 7 0 0 1 14 8.5V14a4.8 4.8 0 1 1-3-4.5V6h3Z" /></svg></a></div><a className="header-contact" href="#reserva"><MessageCircle size={16} /> Consultar</a></header>
    <main>
      {galleryRoom && <div className="gallery-modal" role="dialog" aria-modal="true" aria-label={`Fotos de ${galleryRoom.name}`}><button className="gallery-close" type="button" onClick={() => setGalleryRoom(null)} aria-label="Cerrar galeria"><X size={22} /></button><div className="gallery-content"><div className="gallery-image-wrap">{getGallery(galleryRoom, addedPhotos)[galleryIndex]?.type === 'video' ? <video src={getGallery(galleryRoom, addedPhotos)[galleryIndex].url} controls autoPlay muted playsInline /> : <img src={getGallery(galleryRoom, addedPhotos)[galleryIndex]?.url ?? roomImages[roomAssetKey(galleryRoom)]} alt={`${galleryRoom.name}, foto ${galleryIndex + 1}`} />}<button type="button" className="gallery-arrow gallery-prev" onClick={() => setGalleryIndex((index) => (index - 1 + getGallery(galleryRoom, addedPhotos).length) % getGallery(galleryRoom, addedPhotos).length)} aria-label="Foto anterior"><ChevronLeft size={22} /></button><button type="button" className="gallery-arrow gallery-next" onClick={() => setGalleryIndex((index) => (index + 1) % getGallery(galleryRoom, addedPhotos).length)} aria-label="Foto siguiente"><ChevronRight size={22} /></button></div><div className="gallery-footer"><div><span className="eyebrow light">Galer&iacute;a</span><h2>{galleryRoom.name}</h2><p>Conoce cada rinc&oacute;n antes de enviar tu solicitud.</p></div><span>{galleryIndex + 1} / {getGallery(galleryRoom, addedPhotos).length}</span></div><div className="gallery-thumbs">{getGallery(galleryRoom, addedPhotos).map((media, index) => <button className={galleryIndex === index ? 'active' : ''} type="button" key={media.url} onClick={() => setGalleryIndex(index)}>{media.type === 'video' ? <video src={media.url} muted playsInline /> : <img src={media.url} alt="" />}</button>)}</div></div></div>}
      <section id="inicio" className="hero-section" style={{ backgroundImage: `linear-gradient(90deg, rgba(15, 52, 56, .92) 0%, rgba(15, 52, 56, .68) 48%, rgba(15, 52, 56, .18) 100%), url(${headerImage})` }}><div className="hero-copy"><span className="eyebrow light"><Sparkles size={14} /> Hospedaje y momentos compartidos</span><h1>Un lugar que<br /><em>se siente hogar.</em></h1><p>Ambientes pensados para descansar, celebrar y disfrutar sin complicaciones.</p><a className="primary-button light-button" href="#hospedaje">Elegir mi ambiente <ArrowRight size={17} /></a><div className="hero-note"><ShieldCheck size={17} /> Solicitudes sujetas a confirmaci&oacute;n</div></div><div className="hero-caption hero-caption-over-image"><span>COMO EN CASA</span><strong>Tu pr&oacute;xima pausa<br />empieza aqu&iacute;.</strong></div><a className="scroll-cue" href="#hospedaje"><span>Descubre tu espacio</span><ChevronDown size={17} /></a></section>
      <section className="trust-strip" id="como-funciona"><div className="trust-card trust-card-click"><span className="trust-animation click-animation"><MousePointerClick size={24} /><ThumbsUp size={19} /></span><span><strong>Simple y directo</strong><small>Reserva en pocos pasos</small></span></div><div className="trust-card trust-card-range"><span className="trust-animation range-animation"><b>1</b><i /><b>25</b></span><span><strong>Para estar a tu manera</strong><small>Espacios para 1 a 25 personas</small></span></div><div className="trust-card trust-card-handshake"><span className="trust-animation handshake-animation"><Handshake size={25} /></span><span><strong>Atenci&oacute;n personal</strong><small>Confirmamos cada solicitud</small></span></div></section>
      <section className="content-section" id="hospedaje"><div className="section-heading"><div><span className="eyebrow">Alquiler con hospedaje</span><h2>Descansa como en casa</h2></div><p>Primero selecciona el tipo de experiencia. Despu&eacute;s elige el ambiente que m&aacute;s te guste.</p></div><div className="choice-grid"><button className={`choice-card ${mode === 'stay' ? 'active' : ''}`} onClick={() => chooseMode('stay')} type="button"><span className="choice-index">01</span><span><strong>Alojamiento</strong><small>Para pasar la noche &middot; selecciona ingreso y salida</small></span><ArrowRight size={20} /></button><a className={`choice-card choice-card-link ${mode === 'day' ? 'active' : ''}`} href="#social" onClick={() => setMode('day')}><span className="choice-index">02</span><span><strong>&Aacute;rea social</strong><small>Para pasar el d&iacute;a &middot; elige una fecha</small></span><ArrowRight size={20} /></a></div><div className="selection-hint"><Check size={16} /> {mode === 'stay' ? 'Modalidad seleccionada: alojamiento por noche' : 'Puedes cambiar a &Aacute;rea social cuando quieras'}</div><div className="room-grid">{rooms.filter((room) => room.modes.includes('stay')).map((room, index) => <article className={`room-card room-${index + 1} ${selectedRoom?.id === room.id && mode === 'stay' ? 'selected' : ''}`} key={room.id}><div className="room-visual"><img src={roomImages[room.slug]} alt={`${room.name} de Como en Casa`} /><span className="room-number">0{index + 1}</span><button className="gallery-trigger" type="button" onClick={() => openGallery(room)}><Camera size={15} /> Ver fotos</button></div><div className="room-info"><div><h3>{room.name}</h3><p>{room.description}</p>{room.location && <small className="room-location">📍 {room.location}</small>}</div><div className="room-meta"><span><Users size={15} /> Hasta {room.capacity_max}</span><button type="button" onClick={() => { setMode('stay'); chooseRoom(room) }}>{selectedRoom?.id === room.id && mode === 'stay' ? 'Elegido' : 'Elegir'} <ArrowRight size={15} /></button></div></div></article>)}</div></section>
      <section className="content-section social-section" id="social"><div className="section-heading"><div><span className="eyebrow">Pasar el d&iacute;a &middot; &Aacute;rea social</span><h2>Comparte, disfruta, repite</h2></div><p>Quincho y piscina para crear buenos momentos durante el d&iacute;a. Aqu&iacute; solo necesitas seleccionar una fecha.</p></div><div className="selection-hint social-hint"><Check size={16} /> Modalidad seleccionada: &Aacute;rea social por el d&iacute;a</div><div className="room-grid">{socialRooms.map((room, index) => <article className={`room-card room-${index + 1} ${selectedRoom?.id === room.id && mode === 'day' ? 'selected' : ''}`} key={room.id}><div className="room-visual"><img src={roomImages[room.slug]} alt={`${room.name} de Como en Casa`} /><span className="room-number">0{index + 1}</span><button className="gallery-trigger" type="button" onClick={() => openGallery(room)}><Camera size={15} /> Ver fotos</button></div><div className="room-info"><div><h3>{room.name}</h3><p>{index === 0 ? 'Ambiente 1: quincho, piscina y patio para compartir durante el d\u00eda.' : 'Ambiente 2: un quincho y piscina diferentes para disfrutar en familia o con amigos.'}</p></div><div className="room-meta"><span><Users size={15} /> Hasta 25 personas</span><button type="button" onClick={() => { setMode('day'); chooseRoom(room) }}>{selectedRoom?.id === room.id && mode === 'day' ? 'Elegido' : 'Elegir'} <ArrowRight size={15} /></button></div></div></article>)}</div></section>
      <section className="booking-section" id="reserva"><div className="booking-intro"><span className="eyebrow light">Tu reserva</span><h2>Hag&aacute;moslo<br /><em>realidad.</em></h2><p>Selecciona tus fechas y d&eacute;janos tus datos. Te contactaremos para confirmar disponibilidad.</p><div className="booking-step"><span>01</span><p><strong>Elige tu ambiente</strong><br />{selectedRoom ? selectedRoom.name : 'A\u00fan no seleccionado'}</p></div><div className="booking-step"><span>02</span><p><strong>Selecciona tus fechas</strong><br />{startDate ? `${formatSelection(startDate)}${mode === 'stay' ? `  ${formatSelection(endDate)}` : ''}` : 'A\u00fan no seleccionado'}</p></div></div><div className="booking-panel">{submitted ? <div className="success-state"><span className="success-icon"><Check size={27} /></span><span className="eyebrow">Solicitud recibida</span><h2>Gracias, {form.name.split(' ')[0]}!</h2><p>Tu solicitud para <strong>{selectedRoom?.name}</strong> qued&oacute; registrada de forma local. Cuando conectemos la base de datos, este paso enviar&aacute; autom&aacute;ticamente la reserva.</p><button className="primary-button" type="button" onClick={() => setSubmitted(false)}>Hacer otra solicitud</button></div> : <form onSubmit={submitBooking}><div className="panel-top"><span className="eyebrow">Completa tu solicitud</span><span className="required-note">* Campos obligatorios</span></div><div className="selected-summary"><span className="summary-icon"><House size={19} /></span><span><small>Ambiente seleccionado</small><strong>{selectedRoom?.name ?? 'Elige un ambiente arriba'}</strong>{selectedRoom?.location && <small className="summary-location">📍 {selectedRoom.location}</small>}</span><a href="#hospedaje">Cambiar ambiente</a></div><div className="calendar-wrap"><label>Fechas de tu visita <span>*</span></label><DateRangeCalendar roomId={selectedRoom?.id ?? 'none'} mode={mode} startDate={startDate} endDate={endDate} availability={availability} onChange={(start, end) => { setStartDate(start); setEndDate(end) }} /></div><div className="form-grid"><label>Nombre completo <span>*</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Jos&eacute; Luis M&aacute;rquez" /></label><label>Tel&eacute;fono / WhatsApp <span>*</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="" /></label><label>Personas <span>*</span><small className="capacity-help">Permitido: de {minPeople} a {maxPeople} personas.</small><input type="number" min={minPeople} max={maxPeople} value={form.people} onChange={(e) => { const value = Number(e.target.value); setForm({ ...form, people: Number.isFinite(value) ? Math.min(maxPeople, Math.max(minPeople, value)) : minPeople }) }} /></label><label>Hora de llegada <small>(opcional &middot; aproximada)</small><small className="capacity-help">Horario permitido: de {arrivalMin} a {arrivalMax}.</small><input type="time" min={arrivalMin} max={arrivalMax} value={form.time} onChange={(e) => { const value = e.target.value; const bounded = value && value < arrivalMin ? arrivalMin : value > arrivalMax ? arrivalMax : value; setForm({ ...form, time: bounded }); if (value && (value < arrivalMin || value > arrivalMax)) setError(`El horario se ajustó al rango permitido: de ${arrivalMin} a ${arrivalMax}.`) }} onBlur={() => { if (form.time && (form.time < arrivalMin || form.time > arrivalMax)) setForm({ ...form, time: arrivalMin }) }} /></label></div><p className="schedule-note"><Clock3 size={16} /><span><strong>Horario aproximado de ingreso</strong> El horario de ingreso se coordina con la propietaria. La salida de estad&iacute;a es a las 10:00 a. m. La disponibilidad y cantidad de personas deben ser aprobadas.</span></p><label className="full-field">Cu&eacute;ntanos algo m&aacute;s <small>(opcional)</small><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Alguna consideraci&oacute;n especial..." /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button submit-button" type="submit">Enviar solicitud <ArrowRight size={17} /></button><p className="fine-print"><ShieldCheck size={14} /> Tu solicitud no confirma la reserva. Revisaremos disponibilidad contigo.</p></form>}</div></section>
    </main><footer className="site-footer"><div className="footer-brand"><img src={logoImage} alt="Como en Casa" /><div><strong>COMO EN CASA</strong><small>Descanso que se siente</small></div></div><div className="footer-location">2026 Como en Casa - Tarija, Bolivia</div><div className="social-links"><span>S&iacute;guenos</span><a href="https://www.facebook.com/profile.php?id=61591566301733" target="_blank" rel="noreferrer" aria-label="Facebook"><svg className="social-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3c-3.3 0-5 1.9-5 5v3H6v4h3v6h4v-6h3l1-4h-4V9c0-.7.3-1 1-1Z" /></svg></a><a href="https://www.instagram.com/comoencasatja/" target="_blank" rel="noreferrer" aria-label="Instagram"><svg className="social-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg></a><a href="https://www.tiktok.com/@comoencasatarija?is_from_webapp=1&sender_device=pc" target="_blank" rel="noreferrer" aria-label="TikTok"><svg className="social-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v11.2a4.8 4.8 0 1 1-4-4.7v3.2a1.7 1.7 0 1 0 1 1.5V3h3c.4 2 1.5 3.1 3.5 3.6v3.1A7 7 0 0 1 14 8.5V14a4.8 4.8 0 1 1-3-4.5V6h3Z" /></svg></a></div><a className="footer-top" href="#inicio">Volver al inicio </a></footer>
  </div>
}











