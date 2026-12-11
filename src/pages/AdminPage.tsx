import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Fragment } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleDollarSign,
  Clock3,
  DoorOpen,
  ImagePlus,
  LayoutGrid,
  List,
  LogOut,
  MessageCircle,
  Moon,
  Plus,
  Save,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import {
  formatDate,
  getRoomPhotoUrl,
  nightsBetween,
} from '../lib/booking'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import type {
  BookingMode,
  BookingStatus,
  BusinessSettings,
  Reservation,
  Room,
  RoomPhoto,
  RoomPricing,
} from '../types'

type AdminTab = 'overview' | 'reservations' | 'rooms' | 'settings'
type StatusFilter = 'all' | BookingStatus

type RoomForm = {
  id: string
  active: boolean
  name: string
  description: string
  location: string
  rules: string
  capacityMin: string
  capacityMax: string
  dayCapacityMin: string
  dayCapacityMax: string
  modes: BookingMode[]
  amenities: string
  stayOne: string
  stayTwo: string
  stayThree: string
  stayExtra: string
  dayRateType: 'person' | 'flat'
  dayPerPerson: string
  dayFlat: string
}
const defaultRequestMessageTemplate = [
  '*COMO EN CASA*',
  '*NUEVA SOLICITUD DE RESERVA*',
  '------------------------------',
  '*CÓDIGO:* {{codigo}}',
  '*AMBIENTE:* {{ambiente}}',
  '*MODALIDAD:* {{modalidad}}',
  '*UBICACIÓN EN GOOGLE MAPS:*',
  '{{ubicacion}}',
  '*FECHAS:* {{fechas}}',
  '*PERSONAS:* {{personas}}',
  '*HORA APROXIMADA DE LLEGADA:* {{hora}}',
  '*MONTO ESTIMADO:* {{monto}}',
  '*DURACIÓN:* {{duracion}}',
  '*LIMPIEZA:* {{limpieza}}',
  '*NOMBRE:* {{nombre}}',
  '*TELÉFONO:* {{telefono}}',
  '*NOTAS:* {{notas}}',
  '*REGLAS:* {{reglas}}',
  '*IMPORTANTE:* Esta solicitud queda pendiente de revisión. La reserva solo se confirma cuando la propietaria la aprueba.',
].join('\n')

const blankRoom: RoomForm = {
  id: '',
  active: true,
  name: '',
  description: '',
  location: '',
  rules: '',
  capacityMin: '1',
  capacityMax: '3',
  dayCapacityMin: '20',
  dayCapacityMax: '25',
  modes: ['stay'],
  amenities: '',
  stayOne: '',
  stayTwo: '',
  stayThree: '',
  stayExtra: '',
  dayRateType: 'person',
  dayPerPerson: '',
  dayFlat: '',
}

function displayAmount(amount: number | null) {
  if (amount == null) return 'Cotización personalizada'
  return new Intl.NumberFormat('es-BO', {
    style: 'currency',
    currency: 'BOB',
    maximumFractionDigits: 0,
  }).format(amount)
}

function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return digits.startsWith('591') || digits.length !== 8 ? digits : `591${digits}`
}
function confirmationMessage(reservation: Reservation, room?: Room) {
  const nights = reservation.mode === 'stay' ? nightsBetween(reservation.start_date, reservation.end_date) : 1
  const dateText = reservation.mode === 'stay'
    ? `${formatDate(reservation.start_date)} al ${formatDate(reservation.end_date)} (${nights} ${nights === 1 ? 'noche' : 'noches'})`
    : formatDate(reservation.start_date)
  const acute = { a: String.fromCodePoint(0xe1), i: String.fromCodePoint(0xed), o: String.fromCodePoint(0xf3), e: String.fromCodePoint(0xe9), u: String.fromCodePoint(0xfa), n: String.fromCodePoint(0xf1) }
  return [
    '*COMO EN CASA*',
    '*RESERVA CONFIRMADA*',
    '------------------------------',
    '',
    `*C${acute.o}digo:* ${reservation.code}`,
    `*Ambiente:* ${room?.name ?? 'Ambiente'}`,
    `*Modalidad:* ${reservation.mode === 'stay' ? `Estad${acute.i}a` : `${acute.a}rea social por el d${acute.i}a`}`,
    `*Fecha:* ${dateText}`,
    `*Personas:* ${reservation.people_count}`,
    reservation.entry_time ? `*Ingreso aproximado:* ${reservation.entry_time}` : '',
    `*Monto:* ${displayAmount(reservation.estimated_total)}`,
    room?.location ? `*Ubicaci${acute.o}n en Google Maps:*\n${room.location}` : '',
    '',
    '*Tu reserva fue aprobada por la propietaria.*',
    'El horario de ingreso es aproximado y se coordina previamente.',
    `Si necesitas cambiar alg${acute.u}n dato, resp${acute.o}ndenos por este medio.`,
    '',
    `*Gracias por elegir Como en Casa. ${String.fromCodePoint(0xa1)}Te esperamos!*`,
  ].filter(Boolean).join('\n')
}

function statusName(status: BookingStatus) {
  return {
    pending: 'Pendiente',
    confirmed: 'Confirmada',
    cancelled: 'Anulada',
  }[status]
}

function statusColor(status: BookingStatus) {
  return {
    pending: 'bg-amber-50 text-amber-700',
    confirmed: 'bg-emerald-50 text-emerald-700',
    cancelled: 'bg-slate-100 text-slate-600',
  }[status]
}

function asPositiveNumber(value: string) {
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function addOneDay(date: string) {
  const next = new Date(`${date}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return next.toISOString().slice(0, 10)
}

function todayDate() {
  const today = new Date()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${today.getFullYear()}-${month}-${day}`
}

function roomToForm(room: Room): RoomForm {
  const pricing: RoomPricing = room.pricing
  return {
    id: room.id,
    active: room.active,
    name: room.name,
    description: room.description,
    location: room.location ?? '',
    rules: room.rules ?? '',
    capacityMin: String(room.capacity_min),
    capacityMax: String(room.capacity_max),
    dayCapacityMin: String(room.day_capacity_min ?? 20),
    dayCapacityMax: String(room.day_capacity_max ?? 25),
    modes: room.modes,
    amenities: room.amenities.join(', '),
    stayOne: pricing.stay_per_person?.['1'] == null ? '' : String(pricing.stay_per_person['1']),
    stayTwo: pricing.stay_per_person?.['2'] == null ? '' : String(pricing.stay_per_person['2']),
    stayThree: pricing.stay_per_person?.['3'] == null ? '' : String(pricing.stay_per_person['3']),
    stayExtra: pricing.stay_extra_person == null ? '' : String(pricing.stay_extra_person),
    dayRateType: /quincho|piscina/i.test(`${room.slug} ${room.name}`) ? 'flat' : pricing.day_rate_type ?? 'person',
    dayPerPerson: pricing.day_per_person == null ? '' : String(pricing.day_per_person),
    dayFlat: pricing.day_flat == null ? '' : String(pricing.day_flat),
  }
}

function MessageTemplateEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const editorRef = useRef<HTMLTextAreaElement>(null)
  function insertFormat(before: string, after = before, fallback = 'texto') {
    const editor = editorRef.current
    if (!editor) return
    const start = editor.selectionStart
    const end = editor.selectionEnd
    const selected = value.slice(start, end) || fallback
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`
    onChange(next)
    window.requestAnimationFrame(() => {
      editor.focus()
      const cursor = start + before.length + selected.length + after.length
      editor.setSelectionRange(cursor, cursor)
    })
  }
  const previewHtml = value.replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[character] ?? character)).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>').replace(/_([^_\n]+)_/g, '<em>$1</em>').replace(/~([^~\n]+)~/g, '<s>$1</s>')
  return <div className="mt-2 overflow-hidden rounded-2xl border border-[#e8deeb] bg-white shadow-sm">
    <div className="flex flex-wrap items-center gap-1 border-b border-[#eee5f0] bg-[#fcf8fd] p-2">
      <span className="mr-2 px-2 text-[11px] font-bold uppercase tracking-wider text-[#817586]">Formato</span>
      <button type="button" title="Negrita" onClick={() => insertFormat('*')} className="rounded-lg px-3 py-1.5 text-sm font-black text-[#693879] hover:bg-[#eadcf0]">B</button>
      <button type="button" title="Cursiva" onClick={() => insertFormat('_')} className="rounded-lg px-3 py-1.5 text-sm italic text-[#693879] hover:bg-[#eadcf0]">I</button>
      <button type="button" title="Tachado" onClick={() => insertFormat('~')} className="rounded-lg px-3 py-1.5 text-sm line-through text-[#693879] hover:bg-[#eadcf0]">S</button>
      <button type="button" title="Separador" onClick={() => insertFormat('', '', '\n────────────────────\n')} className="rounded-lg px-3 py-1.5 text-sm text-[#693879] hover:bg-[#eadcf0]">―</button>
      <span className="ml-auto px-2 text-[11px] text-[#9b8da0]">Se enviará con formato de WhatsApp</span>
    </div>
    <textarea ref={editorRef} rows={15} value={value} onChange={(event) => onChange(event.target.value)} placeholder={'*COMO EN CASA*\n*NUEVA SOLICITUD DE RESERVA*\n\n*CÓDIGO:* {{codigo}}'} className="w-full resize-y border-0 px-4 py-3 font-mono text-xs leading-6 text-[#34263b] outline-none" />
    <div className="border-t border-[#eee5f0] bg-[#fffafd] px-4 py-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#9b8da0]">Vista previa</p>
      <div className="whitespace-pre-wrap rounded-xl bg-[#e9f7df] px-3 py-2.5 text-xs leading-5 text-[#263522]" dangerouslySetInnerHTML={{ __html: previewHtml || 'Escribe aquí el mensaje que recibirá la propietaria.' }} />
    </div>
  </div>
}

export function AdminPage() {
  const [darkMode, setDarkMode] = useState(() => window.localStorage.getItem('como-en-casa-admin-theme') === 'dark')
  const [session, setSession] = useState<Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(isSupabaseConfigured)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminCheckedUserId, setAdminCheckedUserId] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [tab, setTab] = useState<AdminTab>('overview')
  const [rooms, setRooms] = useState<Room[]>([])
  const [photos, setPhotos] = useState<RoomPhoto[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [blocks, setBlocks] = useState<
    { id: string; room_id: string; start_date: string; end_date: string; mode: BookingMode; reason: string }[]
  >([])
  const [settings, setSettings] = useState<BusinessSettings>({
    id: 1,
    whatsapp_number: '',
    address: '',
    day_start_time: '08:00',
    day_end_time: '22:00',
    day_base_hours: 4,
    day_base_price: 500,
    day_extra_hour_price: 50,
    cleaning_fee: 150,
    guarantee_amount: 500,
    advance_percentage: 50,
    advance_min_hours: 24,
    advance_non_refundable: true,
    request_message_note: '',
    request_message_template: defaultRequestMessageTemplate,
    updated_at: '',
  })
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [reservationView, setReservationView] = useState<'cards' | 'list'>('cards')
  const [deleteReservationTarget, setDeleteReservationTarget] = useState<Reservation | null>(null)
  const [reservationRoomFilter, setReservationRoomFilter] = useState('all')
  const [reservationDateFilter, setReservationDateFilter] = useState('')
  const [roomForm, setRoomForm] = useState<RoomForm | null>(null)
  const [photoManagerRoom, setPhotoManagerRoom] = useState<Room | null>(null)
  const [photoFiles, setPhotoFiles] = useState<Record<string, File | undefined>>({})
  const [blockRoomId, setBlockRoomId] = useState('')
  const [blockMode, setBlockMode] = useState<BookingMode>('stay')
  const [blockStart, setBlockStart] = useState('')
  const [blockEnd, setBlockEnd] = useState('')
  const [blockReason, setBlockReason] = useState('')

  useEffect(() => {
    window.localStorage.setItem('como-en-casa-admin-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    const client = supabase
    if (!client) return

    void client.auth.getSession().then(({ data, error }) => {
      if (error) setLoginError(error.message)
      setSession(data.session)
      setSessionLoading(false)
    })

    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setSessionLoading(false)
      if (!nextSession) {
        setIsAdmin(false)
        setAdminCheckedUserId(null)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const client = supabase
    const userId = session?.user.id
    if (!client || !userId) return
    let active = true
    void client
      .from('admin_users')
      .select('id')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        if (error) setLoadError(error.message)
        setIsAdmin(Boolean(data))
        setAdminCheckedUserId(userId)
      })
    return () => {
      active = false
    }
  }, [session?.user.id])

  useEffect(() => {
    const client = supabase
    if (!client || !isAdmin) return
    let active = true
    const loadData = async () => {
      const [roomResult, photoResult, reservationResult, blockResult, settingsResult] =
        await Promise.all([
          client.from('rooms').select('*').order('name'),
          client.from('room_photos').select('*').order('sort_order'),
          client.from('reservations').select('*').order('created_at', { ascending: false }),
          client.from('date_blocks').select('*').order('start_date'),
          client.from('business_settings').select('*').eq('id', 1).maybeSingle(),
        ])

      const error =
        roomResult.error ??
        photoResult.error ??
        reservationResult.error ??
        blockResult.error ??
        settingsResult.error
      if (!active) return
      if (error) {
        setLoadError(error.message)
      } else {
        setRooms(roomResult.data ?? [])
        setPhotos(photoResult.data ?? [])
        setReservations(reservationResult.data ?? [])
        setBlocks(blockResult.data ?? [])
        if (settingsResult.data) {
          const loadedSettings = settingsResult.data
          setSettings((current) => ({ ...current, ...loadedSettings, request_message_template: loadedSettings.request_message_template || defaultRequestMessageTemplate }))
        }
        setLoadError('')
      }
    }
    void loadData()
    const channel = client
      .channel('admin-data-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'availability_events' },
        () => void loadData(),
      )
      .subscribe()
    return () => {
      active = false
      void client.removeChannel(channel)
    }
  }, [isAdmin])

  const shownReservations = useMemo(
    () =>
      reservations.filter((reservation) => {
        const statusMatches = filter === 'all' || reservation.status === filter
        const roomMatches =
          reservationRoomFilter === 'all' || reservation.room_id === reservationRoomFilter
        const dateMatches =
          !reservationDateFilter ||
          (reservationDateFilter >= reservation.start_date &&
            reservationDateFilter <
              (reservation.mode === 'day' ? addOneDay(reservation.end_date) : reservation.end_date))
        return statusMatches && roomMatches && dateMatches
      }),
    [filter, reservationDateFilter, reservationRoomFilter, reservations],
  )
  const pendingCount = reservations.filter((reservation) => reservation.status === 'pending').length
  const confirmedCount = reservations.filter((reservation) => reservation.status === 'confirmed').length
  const cancelledCount = reservations.filter((reservation) => reservation.status === 'cancelled').length
  const upcoming = reservations
    .filter(
      (reservation) =>
        reservation.status === 'confirmed' && reservation.start_date >= todayDate(),
    )
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(0, 5)

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setLoginError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setLoginError(error.message)
    setBusy(false)
  }

  async function signOut() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) setLoadError(error.message)
    else {
      setSession(null)
      setIsAdmin(false)
    }
  }

  async function updateReservation(reservation: Reservation, status: 'confirmed' | 'cancelled') {
    if (!supabase) return
    setLoadError('')
    setBusy(true)
    const result =
      status === 'confirmed'
        ? await supabase.rpc('confirm_reservation', { reservation_id: reservation.id })
        : await supabase
            .from('reservations')
            .update({
              status: 'cancelled',
              confirmed_at: null,
              cancelled_at: new Date().toISOString(),
            })
            .eq('id', reservation.id)
    setBusy(false)
    if (result.error) {
      setLoadError(result.error.message)
      return
    }
    const { data, error } = await supabase
      .from('reservations')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) setLoadError(error.message)
    else setReservations(data ?? [])
  }

  async function deleteReservation(reservation: Reservation) {
    if (!supabase) return
    setBusy(true)
    const { error } = await supabase.from('reservations').delete().eq('id', reservation.id)
    setBusy(false)
    if (error) {
      setLoadError(error.message)
      return
    }
    setReservations((current) => current.filter((item) => item.id !== reservation.id))
    setDeleteReservationTarget(null)
  }

  function makeRoomPayload(form: RoomForm) {
    const rates: Record<string, number> = {}
    const one = asPositiveNumber(form.stayOne)
    const two = asPositiveNumber(form.stayTwo)
    const three = asPositiveNumber(form.stayThree)
    if (one != null) rates['1'] = one
    if (two != null) rates['2'] = two
    if (three != null) rates['3'] = three
    const extra = asPositiveNumber(form.stayExtra)
    const dayPerPerson = asPositiveNumber(form.dayPerPerson)
    const dayFlat = asPositiveNumber(form.dayFlat)
    const pricing: RoomPricing = {
      stay_per_person: rates,
      ...(extra != null ? { stay_extra_person: extra } : {}),
      day_rate_type: /quincho|piscina/i.test(form.name) ? 'flat' : form.dayRateType,
      ...(dayPerPerson != null ? { day_per_person: dayPerPerson } : {}),
      ...(dayFlat != null ? { day_flat: dayFlat } : {}),
    }
    return {
      slug: slugify(form.name),
      name: form.name.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
      rules: form.rules.trim(),
      capacity_min: Number(form.capacityMin) || 1,
      capacity_max: Number(form.capacityMax) || 1,
      day_capacity_min: form.modes.includes('day') ? Number(form.dayCapacityMin) || 1 : null,
      day_capacity_max: form.modes.includes('day') ? Number(form.dayCapacityMax) || 1 : null,
      modes: form.modes,
      amenities: form.amenities.split(',').map((amenity) => amenity.trim()).filter(Boolean),
      pricing,
      active: form.active,
    }
  }

  async function saveRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !roomForm) return
    if (!roomForm.modes.length) {
      setLoadError('Selecciona al menos una modalidad para el ambiente.')
      return
    }
    setLoadError('')
    setBusy(true)
    const payload = makeRoomPayload(roomForm)
    const result = roomForm.id
      ? await supabase.from('rooms').update(payload).eq('id', roomForm.id).select('*').single()
      : await supabase.from('rooms').insert(payload).select('*').single()
    setBusy(false)
    if (result.error) {
      setLoadError(result.error.message)
      return
    }
    setRooms((current) => {
      const others = current.filter((room) => room.id !== result.data.id)
      return [...others, result.data].sort((a, b) => a.name.localeCompare(b.name))
    })
    setRoomForm(null)
  }

  async function toggleRoomActive(room: Room) {
    if (!supabase) return
    const { error } = await supabase.from('rooms').update({ active: !room.active }).eq('id', room.id)
    if (error) {
      setLoadError(error.message)
      return
    }
    setRooms((current) =>
      current.map((item) => (item.id === room.id ? { ...item, active: !room.active } : item)),
    )
  }

  async function uploadRoomPhoto(room: Room) {
    if (!supabase) return
    const file = photoFiles[room.id]
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setLoadError('Selecciona una imagen de hasta 10 MB.')
      return
    }
    const path = `${room.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '-')}`
    setBusy(true)
    setLoadError('')
    const upload = await supabase.storage.from('room-photos').upload(path, file, { upsert: false })
    if (upload.error) {
      setBusy(false)
      setLoadError(upload.error.message)
      return
    }
    const photo = await supabase
      .from('room_photos')
      .insert({ room_id: room.id, path, alt: room.name, sort_order: photos.filter((item) => item.room_id === room.id).length })
      .select('*')
      .single()
    if (photo.error) {
      const cleanup = await supabase.storage.from('room-photos').remove([path])
      setBusy(false)
      setLoadError(
        cleanup.error
          ? `${photo.error.message}. No se pudo limpiar la imagen subida: ${cleanup.error.message}`
          : photo.error.message,
      )
      return
    }
    setPhotos((current) => [...current, photo.data])
    setPhotoFiles((current) => ({ ...current, [room.id]: undefined }))
    setBusy(false)
  }

  async function deleteRoomPhoto(photo: RoomPhoto) {
    if (!supabase) return
    const removed = await supabase.from('room_photos').delete().eq('id', photo.id)
    if (removed.error) {
      setLoadError(removed.error.message)
      return
    }
    const fileResult = await supabase.storage.from('room-photos').remove([photo.path])
    setPhotos((current) => current.filter((item) => item.id !== photo.id))
    if (fileResult.error) setLoadError(`La foto se quitó de la galería, pero no del almacenamiento: ${fileResult.error.message}`)
  }

  async function createBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !blockRoomId || !blockStart) return
    const end = blockMode === 'day' ? addOneDay(blockStart) : blockEnd
    if (!end || end <= blockStart) {
      setLoadError('Selecciona una fecha final posterior a la fecha inicial.')
      return
    }
    setBusy(true)
    setLoadError('')
    const result = await supabase.rpc('create_date_block', {
      block_room_id: blockRoomId,
      block_start_date: blockStart,
      block_end_date: end,
      block_mode: blockMode,
      block_reason: blockReason.trim(),
    })
    setBusy(false)
    if (result.error) {
      setLoadError(result.error.message)
      return
    }
    const { data, error } = await supabase.from('date_blocks').select('*').order('start_date')
    if (error) setLoadError(error.message)
    else setBlocks(data ?? [])
    setBlockStart('')
    setBlockEnd('')
    setBlockReason('')
  }

  async function deleteBlock(id: string) {
    if (!supabase) return
    const { error } = await supabase.rpc('delete_date_block', { block_id: id })
    if (error) {
      setLoadError(error.message)
      return
    }
    setBlocks((current) => current.filter((block) => block.id !== id))
  }

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    const settingsPayload = {
        whatsapp_number: settings.whatsapp_number.trim(),
        address: settings.address.trim(),
        day_start_time: settings.day_start_time,
        day_end_time: settings.day_end_time,
        day_base_hours: Number(settings.day_base_hours) || 4,
        day_base_price: Number(settings.day_base_price) || 500,
        day_extra_hour_price: Number(settings.day_extra_hour_price) || 50,
        cleaning_fee: Number(settings.cleaning_fee) || 0,
        guarantee_amount: Number(settings.guarantee_amount) || 0,
        advance_percentage: Number(settings.advance_percentage) || 50,
        advance_min_hours: Number(settings.advance_min_hours) || 24,
        advance_non_refundable: settings.advance_non_refundable,
        request_message_note: settings.request_message_note.trim(),
        request_message_template: settings.request_message_template.trim(),
        updated_at: new Date().toISOString(),
    }
    let { error } = await supabase.from('business_settings').update(settingsPayload).eq('id', 1)
    if (error && /request_message_template|request_message_note|schema cache/i.test(error.message)) {
      const fallback = await supabase.from('business_settings').update({
        whatsapp_number: settingsPayload.whatsapp_number,
        address: settingsPayload.address,
        updated_at: settingsPayload.updated_at,
      }).eq('id', 1)
      error = fallback.error
      if (!error) setLoadError('El número se actualizó. Para guardar también el mensaje y las reglas, aplica la migración 202612110004 en Supabase.')
    }
    setBusy(false)
    if (error) setLoadError(error.message)
  }

  const tabs: { id: AdminTab; label: string; icon: typeof DoorOpen }[] = [
    { id: 'overview', label: 'Resumen', icon: CalendarDays },
    { id: 'reservations', label: 'Solicitudes', icon: Clock3 },
    { id: 'rooms', label: 'Ambientes', icon: DoorOpen },
    { id: 'settings', label: 'Configuración', icon: CircleDollarSign },
  ]

  if (!isSupabaseConfigured) {
    return (
      <AdminShell>
        <AdminMessage
          title="Configura Supabase para continuar"
          message="El panel administrativo usa Supabase Auth, PostgreSQL y Storage. Sigue la guía de configuración del README."
          href="/"
        />
      </AdminShell>
    )
  }

  if (sessionLoading || (session && adminCheckedUserId !== session.user.id)) {
    return (
      <AdminShell>
        <p className="text-sm text-[#817586]">Verificando acceso…</p>
      </AdminShell>
    )
  }

  if (!session) {
    return (
      <AdminShell>
        <form onSubmit={signIn} className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl shadow-[#5c3768]/10 sm:p-9">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#693879] text-white">
            <ShieldCheck size={24} />
          </span>
          <h1 className="mt-5 text-center text-2xl font-semibold text-[#34263b]">Acceso de propietaria</h1>
          <p className="mt-2 text-center text-sm text-[#817586]">
            Ingresa con tu cuenta administrativa de Supabase.
          </p>
          <label className="mt-6 block text-sm font-medium text-[#493950]">
            Correo electrónico
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3.5 py-3 outline-none focus:border-[#9b67a7] focus:ring-2 focus:ring-[#e8d8ec]"
            />
          </label>
          <label className="mt-4 block text-sm font-medium text-[#493950]">
            Contraseña
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3.5 py-3 outline-none focus:border-[#9b67a7] focus:ring-2 focus:ring-[#e8d8ec]"
            />
          </label>
          {loginError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{loginError}</p>}
          <button
            type="submit"
            disabled={busy}
            className="mt-6 w-full rounded-full bg-[#693879] px-5 py-3 font-semibold text-white transition hover:bg-[#552d63] disabled:opacity-60"
          >
            {busy ? 'Ingresando…' : 'Iniciar sesión'}
          </button>
          <a href="/" className="mt-5 block text-center text-sm text-[#693879] hover:underline">
            Volver al sitio
          </a>
        </form>
      </AdminShell>
    )
  }

  if (!isAdmin) {
    return (
      <AdminShell>
        <AdminMessage
          title="Tu cuenta no tiene acceso administrativo"
          message="Solicita a la persona responsable que habilite tu usuario como administrador en Supabase."
          action={signOut}
          actionLabel="Cerrar sesión"
        />
      </AdminShell>
    )
  }

  return (
    <div className={`admin-shell min-h-screen bg-[#fbf7fc] text-[#302737] ${darkMode ? 'admin-dark' : ''}`}>
      <header className="border-b border-[#eee5f0] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <a href="/" className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-[#693879] text-white">
              <ShieldCheck size={21} />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-[0.14em] text-[#693879]">COMO EN CASA</span>
              <span className="text-xs text-[#8b7d90]">Panel administrativo</span>
            </span>
          </a>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[#817586] sm:inline">{session.user.email}</span>
            <button
              type="button"
              onClick={() => setDarkMode((current) => !current)}
              className="inline-flex items-center gap-2 rounded-full border border-[#e9deec] px-3 py-2 text-sm font-medium text-[#693879] hover:bg-[#f8f2fa]"
              aria-label={darkMode ? 'Activar modo claro' : 'Activar modo nocturno'}
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
              <span className="hidden sm:inline">{darkMode ? 'Claro' : 'Nocturno'}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-2 rounded-full border border-[#e9deec] px-4 py-2 text-sm font-medium text-[#693879] hover:bg-[#f8f2fa]"
            >
              <LogOut size={16} /> Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-7 lg:px-8 lg:py-10">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#a267ac]">GESTIÓN DEL NEGOCIO</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#34263b]">Panel de control</h1>
          </div>
          <a href="/" target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-2 rounded-full bg-[#693879] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#69387933] transition hover:-translate-y-0.5 hover:bg-[#552d63]">
            Ver sitio público <ArrowUpRight size={16} />
          </a>
        </div>

        <nav className="mt-7 flex gap-2 overflow-x-auto border-b border-[#eae0ed] pb-2">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === id ? 'bg-[#693879] text-white' : 'text-[#796c7e] hover:bg-white hover:text-[#693879]'
              }`}
            >
              <Icon size={16} /> {label}
              {id === 'reservations' && pendingCount > 0 && (
                <span className={`grid size-5 place-items-center rounded-full text-[11px] ${tab === id ? 'bg-white/20' : 'bg-[#f0e5f3] text-[#693879]'}`}>
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        {loadError && (
          <div role="alert" className="mt-5 flex items-start justify-between gap-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p>{loadError}</p>
            <button type="button" aria-label="Cerrar mensaje" onClick={() => setLoadError('')}>
              <X size={17} />
            </button>
          </div>
        )}

        {tab === 'overview' && (
          <section className="mt-7">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Metric title="Solicitudes totales" value={reservations.length} icon={CalendarDays} />
              <Metric title="Pendientes" value={pendingCount} icon={Clock3} tone="amber" />
              <Metric title="Confirmadas" value={confirmedCount} icon={Check} tone="green" />
              <Metric title="Anuladas" value={cancelledCount} icon={X} tone="slate" />
            </div>
            <div className="mt-7 grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
              <section className="rounded-2xl border border-[#eee5f0] bg-white p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-[#34263b]">Próximas reservas</h2>
                    <p className="mt-1 text-sm text-[#8b7d90]">Reservas confirmadas por fecha de ingreso</p>
                  </div>
                  <button type="button" onClick={() => setTab('reservations')} className="text-sm font-semibold text-[#693879]">
                    Ver todas
                  </button>
                </div>
                {upcoming.length ? (
                  <div className="mt-5 divide-y divide-[#f1eaf2]">
                    {upcoming.map((reservation) => (
                      <ReservationLine
                        key={reservation.id}
                        reservation={reservation}
                        room={rooms.find((room) => room.id === reservation.room_id)}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-6 rounded-xl bg-[#fbf7fc] p-5 text-sm text-[#817586]">
                    No hay próximas reservas confirmadas.
                  </p>
                )}
              </section>
              <section className="rounded-2xl border border-[#eee5f0] bg-white p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-[#34263b]">Ambientes activos</h2>
                <p className="mt-1 text-sm text-[#8b7d90]">{rooms.filter((room) => room.active).length} publicados</p>
                <div className="mt-5 space-y-3">
                  {rooms.filter((room) => room.active).slice(0, 5).map((room) => (
                    <div key={room.id} className="flex items-center justify-between rounded-xl bg-[#fbf7fc] px-4 py-3">
                      <span className="text-sm font-medium text-[#493950]">{room.name}</span>
                      <span className="text-xs text-[#8b7d90]">
                        {room.modes.map((mode) => mode === 'stay' ? 'Estadía' : 'Día').join(' · ')}
                      </span>
                    </div>
                  ))}
                  {rooms.every((room) => !room.active) && (
                    <p className="text-sm text-[#817586]">No hay ambientes activos.</p>
                  )}
                </div>
              </section>
            </div>
            <BlocksManager
              rooms={rooms.filter((room) => room.active)}
              blocks={blocks}
              blockRoomId={blockRoomId}
              blockMode={blockMode}
              blockStart={blockStart}
              blockEnd={blockEnd}
              blockReason={blockReason}
              busy={busy}
              setBlockRoomId={setBlockRoomId}
              setBlockMode={setBlockMode}
              setBlockStart={setBlockStart}
              setBlockEnd={setBlockEnd}
              setBlockReason={setBlockReason}
              onCreate={(event) => void createBlock(event)}
              onDelete={(id) => void deleteBlock(id)}
            />
            <AvailabilityOverview rooms={rooms.filter((room) => room.active)} reservations={reservations} blocks={blocks} />
          </section>
        )}

        {tab === 'reservations' && (
          <section className="mt-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#34263b]">Solicitudes de reserva</h2>
                <p className="mt-1 text-sm text-[#8b7d90]">Revisa la solicitud antes de confirmar disponibilidad.</p>
              </div>
              <label className="text-sm font-medium text-[#655a69]">
                Estado
                <select
                  value={filter}
                  onChange={(event) => setFilter(event.target.value as StatusFilter)}
                  className="ml-2 rounded-xl border border-[#e8deeb] bg-white px-3 py-2"
                >
                  <option value="all">Todos</option>
                  <option value="pending">Pendientes</option>
                  <option value="confirmed">Confirmadas</option>
                  <option value="cancelled">Anuladas</option>
                </select>
              </label>
              <label className="text-sm font-medium text-[#655a69]">
                Ambiente
                <select
                  value={reservationRoomFilter}
                  onChange={(event) => setReservationRoomFilter(event.target.value)}
                  className="ml-2 rounded-xl border border-[#e8deeb] bg-white px-3 py-2"
                >
                  <option value="all">Todos</option>
                  {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-[#655a69]">
                Fecha
                <input
                  type="date"
                  value={reservationDateFilter}
                  onChange={(event) => setReservationDateFilter(event.target.value)}
                  className="ml-2 rounded-xl border border-[#e8deeb] bg-white px-3 py-2"
                />
              </label>
              <div className="flex items-center rounded-xl border border-[#e8deeb] bg-white p-1">
                <button type="button" onClick={() => setReservationView('cards')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${reservationView === 'cards' ? 'bg-[#693879] text-white' : 'text-[#817586]'}`}>
                  <LayoutGrid size={15} /> Tarjetas
                </button>
                <button type="button" onClick={() => setReservationView('list')} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${reservationView === 'list' ? 'bg-[#693879] text-white' : 'text-[#817586]'}`}>
                  <List size={15} /> Lista
                </button>
              </div>
            </div>
            <div className="mt-5 overflow-hidden rounded-2xl border border-[#eee5f0] bg-white">
              {shownReservations.length ? (
                <div className={reservationView === 'cards' ? 'grid gap-4 p-4 lg:grid-cols-2' : 'divide-y divide-[#f1eaf2]'}>
                  {shownReservations.map((reservation) => (
                    <ReservationCard
                      key={reservation.id}
                      reservation={reservation}
                      room={rooms.find((room) => room.id === reservation.room_id)}
                      busy={busy}
                      onConfirm={() => void updateReservation(reservation, 'confirmed')}
                      onCancel={() => void updateReservation(reservation, 'cancelled')}
                      onDelete={() => setDeleteReservationTarget(reservation)}
                    />
                  ))}
                </div>
              ) : (
                <p className="p-8 text-center text-sm text-[#817586]">No hay solicitudes para este filtro.</p>
              )}
            </div>
          </section>
        )}

        {tab === 'rooms' && (
          <section className="mt-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#34263b]">Ambientes y tarifas</h2>
                <p className="mt-1 text-sm text-[#8b7d90]">Administra disponibilidad, capacidad, precios y fotografías.</p>
              </div>
              <button
                type="button"
                onClick={() => setRoomForm({ ...blankRoom })}
                className="inline-flex items-center gap-2 rounded-full bg-[#693879] px-5 py-2.5 text-sm font-semibold text-white"
              >
                <Plus size={17} /> Nuevo ambiente
              </button>
            </div>
            {roomForm && (
              <RoomEditor
                form={roomForm}
                busy={busy}
                setForm={setRoomForm}
                onSubmit={(event) => void saveRoom(event)}
                onClose={() => setRoomForm(null)}
              />
            )}
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              {rooms.map((room) => (
                <RoomManagementCard
                  key={room.id}
                  room={room}
                  photos={photos.filter((photo) => photo.room_id === room.id)}
                  selectedFile={photoFiles[room.id]}
                  busy={busy}
                  onEdit={() => setRoomForm(roomToForm(room))}
                  onManagePhotos={() => setPhotoManagerRoom(room)}
                  onToggle={() => void toggleRoomActive(room)}
                  onFileChange={(file) => setPhotoFiles((current) => ({ ...current, [room.id]: file }))}
                  onUpload={() => void uploadRoomPhoto(room)}
                  onDeletePhoto={(photo) => void deleteRoomPhoto(photo)}
                />
              ))}
            </div>
            {photoManagerRoom && (
              <PhotoGalleryManager
                room={photoManagerRoom}
                photos={photos.filter((photo) => photo.room_id === photoManagerRoom.id)}
                selectedFile={photoFiles[photoManagerRoom.id]}
                busy={busy}
                onClose={() => setPhotoManagerRoom(null)}
                onFileChange={(file) => setPhotoFiles((current) => ({ ...current, [photoManagerRoom.id]: file }))}
                onUpload={() => void uploadRoomPhoto(photoManagerRoom)}
                onDeletePhoto={(photo) => void deleteRoomPhoto(photo)}
              />
            )}
          </section>
        )}

        {tab === 'settings' && (
          <section className="mt-7 grid gap-5 lg:grid-cols-2">
            <form onSubmit={(event) => void saveSettings(event)} className="rounded-2xl border border-[#eee5f0] bg-white p-5 sm:p-7">
              <h2 className="text-lg font-semibold text-[#34263b]">Datos de contacto</h2>
              <p className="mt-1 text-sm text-[#8b7d90]">Se muestran en la página pública y en los mensajes de WhatsApp.</p>
              <label className="mt-5 block text-sm font-medium text-[#493950]">
                Número de WhatsApp del negocio
                <input
                  type="tel"
                  value={settings.whatsapp_number}
                  onChange={(event) => setSettings({ ...settings, whatsapp_number: event.target.value })}
                  placeholder="59170000000"
                  className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3.5 py-3 outline-none focus:border-[#9b67a7]"
                />
              </label>
              <label className="mt-4 block text-sm font-medium text-[#493950]">
                Dirección o referencia
                <input
                  value={settings.address}
                  onChange={(event) => setSettings({ ...settings, address: event.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3.5 py-3 outline-none focus:border-[#9b67a7]"
                />
              </label>
              <div className="mt-6 rounded-2xl border border-[#eadcdf] bg-[#fcf8fd] p-4">
                <h3 className="font-semibold text-[#34263b]">Reglas del área social / quinchos</h3>
                <p className="mt-1 text-xs text-[#817586]">Estos datos se mostrarán al cliente y se usarán para orientar la solicitud.</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#493950]">Horario desde<input type="time" value={settings.day_start_time} onChange={(event) => setSettings({ ...settings, day_start_time: event.target.value })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Horario hasta<input type="time" value={settings.day_end_time} onChange={(event) => setSettings({ ...settings, day_end_time: event.target.value })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Horas base<input type="number" min="1" value={settings.day_base_hours} onChange={(event) => setSettings({ ...settings, day_base_hours: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Precio base (Bs)<input type="number" min="0" value={settings.day_base_price} onChange={(event) => setSettings({ ...settings, day_base_price: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Bs por hora adicional<input type="number" min="0" value={settings.day_extra_hour_price} onChange={(event) => setSettings({ ...settings, day_extra_hour_price: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Servicio de limpieza (Bs)<input type="number" min="0" value={settings.cleaning_fee} onChange={(event) => setSettings({ ...settings, cleaning_fee: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Garantía (Bs)<input type="number" min="0" value={settings.guarantee_amount} onChange={(event) => setSettings({ ...settings, guarantee_amount: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Anticipo (%)<input type="number" min="0" max="100" value={settings.advance_percentage} onChange={(event) => setSettings({ ...settings, advance_percentage: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                  <label className="text-xs font-semibold text-[#493950]">Anticipación mínima (horas)<input type="number" min="0" value={settings.advance_min_hours} onChange={(event) => setSettings({ ...settings, advance_min_hours: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-[#e8deeb] px-3 py-2 text-sm" /></label>
                </div>
                <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#493950]"><input type="checkbox" checked={settings.advance_non_refundable} onChange={(event) => setSettings({ ...settings, advance_non_refundable: event.target.checked })} className="accent-[#693879]" /> El anticipo no es reembolsable</label>
              </div>
              <label className="mt-4 block text-sm font-medium text-[#493950]">Mensaje base de la solicitud
                <MessageTemplateEditor value={settings.request_message_template} onChange={(value) => setSettings({ ...settings, request_message_template: value })} />
                <textarea rows={15} value={settings.request_message_template} onChange={(event) => setSettings({ ...settings, request_message_template: event.target.value })} placeholder={'*COMO EN CASA*\n*NUEVA SOLICITUD DE RESERVA*\n\n*CÓDIGO:* {{codigo}}'} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3.5 py-3 font-mono text-xs leading-5 outline-none focus:border-[#9b67a7]" />
                <span className="mt-1 block text-xs font-normal text-[#817586]">Puedes usar: {'{{codigo}}'}, {'{{ambiente}}'}, {'{{modalidad}}'}, {'{{ubicacion}}'}, {'{{fechas}}'}, {'{{personas}}'}, {'{{hora}}'}, {'{{monto}}'}, {'{{duracion}}'}, {'{{limpieza}}'}, {'{{nombre}}'}, {'{{telefono}}'}, {'{{notas}}'} y {'{{reglas}}'}.</span>
              </label>
              <label className="mt-4 block text-sm font-medium text-[#493950]">Mensaje adicional de la solicitud (opcional)
                <textarea rows={3} value={settings.request_message_note} onChange={(event) => setSettings({ ...settings, request_message_note: event.target.value })} placeholder="Ej. Recuerda que la disponibilidad debe ser aprobada." className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3.5 py-3 outline-none focus:border-[#9b67a7]" />
              </label>
              <button type="submit" disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#693879] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                <Save size={16} /> Guardar datos
              </button>
            </form>
            <BlocksManager
              rooms={rooms.filter((room) => room.active)}
              blocks={blocks}
              blockRoomId={blockRoomId}
              blockMode={blockMode}
              blockStart={blockStart}
              blockEnd={blockEnd}
              blockReason={blockReason}
              busy={busy}
              setBlockRoomId={setBlockRoomId}
              setBlockMode={setBlockMode}
              setBlockStart={setBlockStart}
              setBlockEnd={setBlockEnd}
              setBlockReason={setBlockReason}
              onCreate={(event) => void createBlock(event)}
              onDelete={(id) => void deleteBlock(id)}
            />
          </section>
        )}
      </main>
      {deleteReservationTarget && (
        <ConfirmDeleteModal
          reservation={deleteReservationTarget}
          busy={busy}
          onClose={() => setDeleteReservationTarget(null)}
          onConfirm={() => void deleteReservation(deleteReservationTarget)}
        />
      )}
    </div>
  )
}

function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[#fbf7fc] px-5 py-10">
      {children}
    </div>
  )
}

function AdminMessage({
  title,
  message,
  href,
  action,
  actionLabel,
}: {
  title: string
  message: string
  href?: string
  action?: () => void
  actionLabel?: string
}) {
  return (
    <section className="w-full max-w-lg rounded-3xl bg-white p-8 text-center shadow-xl shadow-[#5c3768]/10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f0e5f3] text-[#693879]">
        <ShieldCheck size={24} />
      </span>
      <h1 className="mt-5 text-2xl font-semibold text-[#34263b]">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-[#817586]">{message}</p>
      {href && <a href={href} className="mt-5 inline-block text-sm font-semibold text-[#693879]">Volver</a>}
      {action && (
        <button type="button" onClick={action} className="mt-5 rounded-full bg-[#693879] px-5 py-2.5 text-sm font-semibold text-white">
          {actionLabel}
        </button>
      )}
    </section>
  )
}

function Metric({
  title,
  value,
  icon: Icon,
  tone = 'purple',
}: {
  title: string
  value: number
  icon: typeof DoorOpen
  tone?: 'purple' | 'amber' | 'green' | 'slate'
}) {
  const tones = {
    purple: 'bg-[#f0e5f3] text-[#693879]',
    amber: 'bg-amber-50 text-amber-700',
    green: 'bg-emerald-50 text-emerald-700',
    slate: 'bg-slate-100 text-slate-600',
  }
  return (
    <div className="rounded-2xl border border-[#eee5f0] bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#817586]">{title}</p>
        <span className={`grid size-10 place-items-center rounded-xl ${tones[tone]}`}>
          <Icon size={19} />
        </span>
      </div>
      <p className="mt-4 text-3xl font-semibold text-[#34263b]">{value}</p>
    </div>
  )
}

function ReservationLine({ reservation, room }: { reservation: Reservation; room?: Room }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p className="font-semibold text-[#493950]">{reservation.customer_name}</p>
        <p className="mt-1 text-xs text-[#8b7d90]">
          {room?.name ?? 'Ambiente'} · {reservation.code}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm font-medium text-[#493950]">{formatDate(reservation.start_date)}</p>
        <p className="mt-1 text-xs text-[#8b7d90]">{displayAmount(reservation.estimated_total)}</p>
      </div>
    </div>
  )
}

function ReservationCard({
  reservation,
  room,
  busy,
  onConfirm,
  onCancel,
  onDelete,
}: {
  reservation: Reservation
  room?: Room
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
  onDelete: () => void
}) {
  const message = reservation.status === 'confirmed'
    ? confirmationMessage(reservation, room)
    : `Hola ${reservation.customer_name}, te contacto sobre tu solicitud ${reservation.code} en COMO EN CASA. Estoy revisando disponibilidad y te confirmaré cualquier novedad por este medio.`
  return (
    <article className="rounded-2xl border border-[#eee5f0] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[#34263b]">{reservation.customer_name}</h3>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusColor(reservation.status)}`}>
              {statusName(reservation.status)}
            </span>
          </div>
          <p className="mt-1 text-xs font-semibold tracking-wide text-[#9b67a7]">{reservation.code}</p>
        </div>
        <div className="text-sm font-semibold text-[#493950]">{displayAmount(reservation.estimated_total)}</div>
      </div>
      <div className="mt-4 grid gap-3 text-sm text-[#756a79] sm:grid-cols-2 lg:grid-cols-4">
        <p><span className="block text-xs text-[#a095a5]">Ambiente / modalidad</span>{room?.name ?? 'Ambiente'} · {reservation.mode === 'stay' ? 'Estadía' : 'Uso por el día'}</p>
        <p><span className="block text-xs text-[#a095a5]">Fecha(s)</span>{formatDate(reservation.start_date)}{reservation.mode === 'stay' ? ` — ${formatDate(reservation.end_date)} (${nightsBetween(reservation.start_date, reservation.end_date)} noches)` : ''}</p>
        <p><span className="block text-xs text-[#a095a5]">Personas / ingreso</span>{reservation.people_count} personas{reservation.entry_time ? ` · ${reservation.entry_time}` : ''}</p>
        <p><span className="block text-xs text-[#a095a5]">WhatsApp</span>{reservation.customer_phone}</p>
      </div>
      {reservation.notes && <p className="mt-3 rounded-xl bg-[#fbf7fc] p-3 text-sm text-[#756a79]">{reservation.notes}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={`https://wa.me/${formatPhone(reservation.customer_phone)}?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-[#e6d9ea] px-4 py-2 text-xs font-semibold text-[#693879] hover:bg-[#f8f2fa]"
        >
          <MessageCircle size={15} /> {reservation.status === 'confirmed' ? 'Enviar confirmación' : 'Contactar'}
        </a>
        {reservation.status === 'pending' && (
          <>
            <button type="button" disabled={busy} onClick={onConfirm} className="inline-flex items-center gap-2 rounded-full bg-[#693879] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              <Check size={15} /> Confirmar
            </button>
            <button type="button" disabled={busy} onClick={onCancel} className="inline-flex items-center gap-2 rounded-full border border-[#eadcdf] px-4 py-2 text-xs font-semibold text-[#85525a] disabled:opacity-50">
              <X size={15} /> Rechazar
            </button>
          </>
        )}
        {reservation.status === 'confirmed' && (
          <button type="button" disabled={busy} onClick={onCancel} className="inline-flex items-center gap-2 rounded-full border border-[#eadcdf] px-4 py-2 text-xs font-semibold text-[#85525a] disabled:opacity-50">
            <X size={15} /> Anular reserva
          </button>
        )}
        {reservation.status === 'cancelled' && (
          <button type="button" disabled={busy} onClick={onDelete} className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 disabled:opacity-50">
            <Trash2 size={15} /> Eliminar de la lista
          </button>
        )}
      </div>
    </article>
  )
}

function ConfirmDeleteModal({
  reservation,
  busy,
  onClose,
  onConfirm,
}: {
  reservation: Reservation
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[#101827cc] p-4" role="dialog" aria-modal="true" aria-labelledby="delete-reservation-title">
      <div className="w-full max-w-md rounded-3xl border border-red-100 bg-white p-6 shadow-2xl sm:p-8">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-100 text-red-600">
          <Trash2 size={24} />
        </div>
        <h2 id="delete-reservation-title" className="mt-5 text-center text-xl font-semibold text-[#34263b]">¿Eliminar esta solicitud?</h2>
        <p className="mt-2 text-center text-sm leading-6 text-[#817586]">
          Se eliminará la solicitud anulada de la lista. Esta acción no se puede deshacer.
        </p>
        <div className="mt-6 rounded-2xl bg-[#fbf7fc] p-4 text-center">
          <p className="font-semibold text-[#493950]">{reservation.customer_name}</p>
          <p className="mt-1 text-xs text-[#817586]">Código {reservation.code}</p>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2.5 text-sm font-semibold text-[#756a79] hover:bg-[#f8f2fa]">Conservar</button>
          <button type="button" disabled={busy} onClick={onConfirm} className="inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
            <Trash2 size={16} /> {busy ? 'Eliminando…' : 'Sí, eliminar'}
          </button>
        </div>
      </div>
    </div>
  )
}

function RoomEditor({
  form,
  busy,
  setForm,
  onSubmit,
  onClose,
}: {
  form: RoomForm
  busy: boolean
  setForm: (form: RoomForm | null) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  const isHourlyDayRoom = /quincho|piscina/i.test(form.name)
  function patch(values: Partial<RoomForm>) {
    setForm({ ...form, ...values })
  }
  function toggleMode(mode: BookingMode) {
    patch({
      modes: form.modes.includes(mode)
        ? form.modes.filter((item) => item !== mode)
        : [...form.modes, mode],
    })
  }
  return (
    <form onSubmit={onSubmit} className="mt-5 rounded-2xl border border-[#e9deec] bg-white p-5 sm:p-7">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-[#34263b]">{form.id ? 'Editar ambiente' : 'Nuevo ambiente'}</h3>
        <button type="button" aria-label="Cerrar formulario" onClick={onClose} className="grid size-9 place-items-center rounded-full text-[#693879] hover:bg-[#f8f2fa]">
          <X size={18} />
        </button>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-[#493950]">
          Nombre
          <input required value={form.name} onChange={(event) => patch({ name: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5 outline-none focus:border-[#9b67a7]" />
        </label>
        <label className="text-sm font-medium text-[#493950]">
          Enlace de Google Maps
          <input type="url" value={form.location} onChange={(event) => patch({ location: event.target.value })} placeholder="https://maps.google.com/..." className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5 outline-none focus:border-[#9b67a7]" />
          <span className="mt-1 block text-xs font-normal text-[#817586]">Pega el enlace de Google Maps. Se mostrará una vista previa al cliente.</span>
        </label>
        <div className="text-sm font-medium text-[#493950]">
          Modalidades
          <div className="mt-2 flex gap-4">
            {(['stay', 'day'] as const).map((mode) => (
              <label key={mode} className="flex items-center gap-2 font-normal">
                <input type="checkbox" checked={form.modes.includes(mode)} onChange={() => toggleMode(mode)} className="accent-[#693879]" />
                {mode === 'stay' ? 'Estadía' : 'Uso por el día'}
              </label>
            ))}
          </div>
        </div>
        <label className="text-sm font-medium text-[#493950] sm:col-span-2">
          Descripción
          <textarea rows={2} value={form.description} onChange={(event) => patch({ description: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5 outline-none focus:border-[#9b67a7]" />
        </label>
        <label className="text-sm font-medium text-[#493950]">
          Capacidad mínima (estadía)
          <input type="number" min={1} required value={form.capacityMin} onChange={(event) => patch({ capacityMin: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5" />
        </label>
        <label className="text-sm font-medium text-[#493950]">
          Capacidad máxima (estadía)
          <input type="number" min={1} required value={form.capacityMax} onChange={(event) => patch({ capacityMax: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5" />
        </label>
        {form.modes.includes('day') && (
          <>
            <label className="text-sm font-medium text-[#493950]">
              Capacidad mínima (día)
              <input type="number" min={1} required value={form.dayCapacityMin} onChange={(event) => patch({ dayCapacityMin: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5" />
            </label>
            <label className="text-sm font-medium text-[#493950]">
              Capacidad máxima (día)
              <input type="number" min={1} required value={form.dayCapacityMax} onChange={(event) => patch({ dayCapacityMax: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5" />
            </label>
          </>
        )}
        <label className="text-sm font-medium text-[#493950] sm:col-span-2">
          Características (separadas por coma)
          <input value={form.amenities} onChange={(event) => patch({ amenities: event.target.value })} placeholder="Wi-Fi, cocina equipada, estacionamiento" className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5" />
        </label>
        <label className="text-sm font-medium text-[#493950] sm:col-span-2">
          Reglas y detalles del ambiente
          <textarea rows={5} value={form.rules} onChange={(event) => patch({ rules: event.target.value })} placeholder="Ej. Horario de 08:00 a 22:00..." className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5" />
          <span className="mt-1 block text-xs font-normal text-[#817586]">Este texto se puede mostrar al cliente y se incluirá en la solicitud de WhatsApp.</span>
        </label>
      </div>
      <div className="mt-5 grid gap-5 rounded-2xl bg-[#fbf7fc] p-4 sm:grid-cols-2">
        <fieldset className="space-y-3">
          <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#493950]">
            <CircleDollarSign size={16} className="text-[#9b67a7]" /> Tarifas por noche (Bs)
          </legend>
          {[
            ['1 persona', 'stayOne'],
            ['2 personas', 'stayTwo'],
            ['3 personas', 'stayThree'],
            ['Cada persona adicional', 'stayExtra'],
          ].map(([label, key]) => (
            <label key={key} className="flex items-center justify-between gap-3 text-xs text-[#756a79]">
              {label}
              <input
                type="number"
                min={0}
                value={form[key as keyof RoomForm] as string}
                onChange={(event) => patch({ [key]: event.target.value })}
                className="w-28 rounded-lg border border-[#e8deeb] bg-white px-2.5 py-2 text-sm outline-none focus:border-[#9b67a7]"
              />
            </label>
          ))}
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#493950]">
            <CircleDollarSign size={16} className="text-[#9b67a7]" /> Tarifa por jornada (Bs)
          </legend>
          {isHourlyDayRoom ? <p className="rounded-lg bg-[#fff1e9] p-3 text-xs leading-5 text-[#8f5142]">Este ambiente se cobra por horas, no por persona. Configura aquí el precio base y las horas adicionales en las reglas del negocio.</p> : <select value={form.dayRateType} onChange={(event) => patch({ dayRateType: event.target.value as RoomForm['dayRateType'] })} className="w-full rounded-lg border border-[#e8deeb] bg-white px-3 py-2 text-sm">
            <option value="person">Por persona</option>
            <option value="flat">Por jornada</option>
          </select>}
          {!isHourlyDayRoom && <label className="block text-xs text-[#756a79]">
            Precio por persona
            <input type="number" min={0} value={form.dayPerPerson} onChange={(event) => patch({ dayPerPerson: event.target.value })} className="mt-1 w-full rounded-lg border border-[#e8deeb] bg-white px-3 py-2 text-sm" />
          </label>}
          <label className="block text-xs text-[#756a79]">
            {isHourlyDayRoom ? 'Precio base por 4 horas' : 'Precio por jornada'}
            <input type="number" min={0} value={form.dayFlat} onChange={(event) => patch({ dayFlat: event.target.value })} className="mt-1 w-full rounded-lg border border-[#e8deeb] bg-white px-3 py-2 text-sm" />
          </label>
          {isHourlyDayRoom && <p className="text-[11px] leading-4 text-[#817586]">Las horas 5, 6 y siguientes se calculan con el valor adicional configurado en Configuración del negocio.</p>}
        </fieldset>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-full px-4 py-2.5 text-sm font-semibold text-[#756a79]">Cancelar</button>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-[#693879] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          <Save size={16} /> {busy ? 'Guardando…' : 'Guardar ambiente'}
        </button>
      </div>
    </form>
  )
}

function PhotoGalleryManager({
  room,
  photos,
  selectedFile,
  busy,
  onClose,
  onFileChange,
  onUpload,
  onDeletePhoto,
}: {
  room: Room
  photos: RoomPhoto[]
  selectedFile?: File
  busy: boolean
  onClose: () => void
  onFileChange: (file?: File) => void
  onUpload: () => void
  onDeletePhoto: (photo: RoomPhoto) => void
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#102b2dcc] p-4" role="dialog" aria-modal="true" aria-label={`Administrar galería de ${room.name}`}>
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#a267ac]">Galería de fotos</p>
            <h2 className="mt-1 text-2xl font-semibold text-[#34263b]">{room.name}</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#817586]">
              Las fotos actuales se conservan tal como están. Desde aquí puedes agregar más fotos a la galería existente.
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full border border-[#e8deeb] text-[#693879] hover:bg-[#f8f2fa]" aria-label="Cerrar galería">
            <X size={18} />
          </button>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((photo) => (
            <div key={photo.id} className="group relative aspect-square overflow-hidden rounded-2xl bg-[#f0e5f3]">
              <img src={getRoomPhotoUrl(photo.path)} alt={photo.alt} className="size-full object-cover" />
              <button type="button" onClick={() => onDeletePhoto(photo)} aria-label="Eliminar foto agregada" className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!photos.length && <p className="col-span-full rounded-2xl border border-dashed border-[#e8deeb] p-8 text-center text-sm text-[#817586]">Aún no hay fotos adicionales. Las fotos originales del proyecto siguen visibles en la galería pública.</p>}
        </div>
        <div className="mt-6 rounded-2xl border border-[#ead8ef] bg-[#fbf7fc] p-4">
          <p className="text-sm font-semibold text-[#493950]">Agregar más fotos</p>
          <p className="mt-1 text-xs text-[#817586]">Selecciona una imagen para añadirla sin reemplazar las fotos existentes.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#d8c3df] bg-white px-4 py-2.5 text-xs font-semibold text-[#693879] hover:bg-[#f8f2fa]">
              <ImagePlus size={16} /> Seleccionar foto
              <input type="file" accept="image/*" className="sr-only" onChange={(event) => onFileChange(event.target.files?.[0])} />
            </label>
            {selectedFile && <span className="max-w-60 truncate text-xs text-[#817586]">{selectedFile.name}</span>}
            <button type="button" disabled={!selectedFile || busy} onClick={onUpload} className="rounded-full bg-[#693879] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">
              {busy ? 'Agregando…' : 'Agregar a la galería'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function RoomManagementCard({
  room,
  photos,
  selectedFile,
  busy,
  onEdit,
  onManagePhotos,
  onToggle,
  onFileChange,
  onUpload,
  onDeletePhoto,
}: {
  room: Room
  photos: RoomPhoto[]
  selectedFile?: File
  busy: boolean
  onEdit: () => void
  onManagePhotos: () => void
  onToggle: () => void
  onFileChange: (file?: File) => void
  onUpload: () => void
  onDeletePhoto: (photo: RoomPhoto) => void
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-[#eee5f0] bg-white">
      <div className="flex items-start justify-between gap-3 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-[#34263b]">{room.name}</h3>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${room.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
              {room.active ? 'Activo' : 'Oculto'}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#817586]">{room.description || 'Sin descripción'}</p>
          <p className="mt-2 text-xs text-[#9a8d9e]">
            {room.modes.map((mode) => mode === 'stay' ? 'Estadía' : 'Día').join(' · ')} · Hasta {room.capacity_max} personas
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onManagePhotos} className="rounded-full border border-[#e8deeb] px-3.5 py-2 text-xs font-semibold text-[#693879] hover:bg-[#f8f2fa]">
            Galer&iacute;a
          </button>
          <button type="button" onClick={onEdit} className="rounded-full border border-[#e8deeb] px-3.5 py-2 text-xs font-semibold text-[#693879] hover:bg-[#f8f2fa]">
            Editar
          </button>
        </div>
      </div>
      <div className="flex gap-2 overflow-x-auto px-5 pb-3">
        {photos.map((photo) => (
          <div key={photo.id} className="group relative size-24 shrink-0 overflow-hidden rounded-xl bg-[#f0e5f3]">
            <img src={getRoomPhotoUrl(photo.path)} alt={photo.alt} className="size-full object-cover" />
            <button type="button" onClick={() => onDeletePhoto(photo)} aria-label="Eliminar fotografía" className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/55 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {photos.length === 0 && <p className="py-2 text-xs text-[#9a8d9e]">Sin fotografías cargadas.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f1eaf2] px-5 py-4">
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e8deeb] px-3 py-2 text-xs font-semibold text-[#693879]">
            <ImagePlus size={15} /> Agregar m&aacute;s fotos
            <input type="file" accept="image/*" className="sr-only" onChange={(event) => onFileChange(event.target.files?.[0])} />
          </label>
          {selectedFile && <span className="max-w-36 truncate text-xs text-[#817586]">{selectedFile.name}</span>}
          <button type="button" disabled={!selectedFile || busy} onClick={onUpload} className="rounded-full bg-[#693879] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40">
            Agregar a la galer&iacute;a
          </button>
        </div>
        <button type="button" onClick={onToggle} className="text-xs font-semibold text-[#85525a]">
          {room.active ? 'Desactivar' : 'Activar'}
        </button>
      </div>
    </article>
  )
}

function AvailabilityOverview({
  rooms,
  reservations,
  blocks,
}: {
  rooms: Room[]
  reservations: Reservation[]
  blocks: { id: string; room_id: string; start_date: string; end_date: string; mode: BookingMode; reason: string }[]
}) {
  const start = todayDate()
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(`${start}T12:00:00Z`)
    date.setUTCDate(date.getUTCDate() + index)
    return date.toISOString().slice(0, 10)
  })
  const dateLabel = (date: string) => new Intl.DateTimeFormat('es-BO', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
  const overlaps = (date: string, startDate: string, endDate: string, mode: BookingMode) => date >= startDate && date < (mode === 'day' ? addOneDay(endDate) : endDate)

  function cell(roomId: string, date: string) {
    const roomReservation = reservations.find((reservation) => reservation.room_id === roomId && reservation.status !== 'cancelled' && overlaps(date, reservation.start_date, reservation.end_date, reservation.mode))
    if (roomReservation?.status === 'confirmed') return { label: 'Ocupado', className: 'bg-[#d96d5a] text-white' }
    if (roomReservation?.status === 'pending') return { label: 'Pendiente', className: 'bg-[#e7ad58] text-[#4d3518]' }
    const blocked = blocks.some((block) => block.room_id === roomId && overlaps(date, block.start_date, block.end_date, block.mode))
    if (blocked) return { label: 'Bloqueado', className: 'bg-[#697386] text-white' }
    return { label: 'Disponible', className: 'bg-[#d9f0e7] text-[#34705c]' }
  }

  return (
    <section className="mt-7 overflow-hidden rounded-2xl border border-[#eee5f0] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#a267ac]">Vista rápida</p>
          <h2 className="mt-1 text-lg font-semibold text-[#34263b]">Disponibilidad por ambiente</h2>
          <p className="mt-1 text-sm text-[#8b7d90]">Próximos 14 días. Revisa fechas ocupadas sin entrar a cada solicitud.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-[#817586]">
          <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#d96d5a]" /> Ocupado</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#e7ad58]" /> Pendiente</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#697386]" /> Bloqueado</span>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto pb-1">
        <div className="min-w-[850px]">
          <div className="grid grid-cols-[170px_repeat(14,minmax(42px,1fr))] gap-1">
            <span className="px-2 py-2 text-xs font-semibold text-[#817586]">Ambiente</span>
            {days.map((date) => <span key={date} className="px-1 py-2 text-center text-[10px] font-semibold capitalize text-[#817586]">{dateLabel(date)}</span>)}
            {rooms.map((room) => (
              <Fragment key={room.id}>
                <span className="flex items-center rounded-lg bg-[#fbf7fc] px-3 py-2 text-xs font-semibold text-[#493950]">{room.name}</span>
                {days.map((date) => {
                  const status = cell(room.id, date)
                  return <span key={`${room.id}-${date}`} title={`${room.name}: ${status.label}`} className={`flex min-h-9 items-center justify-center rounded-lg px-1 text-[9px] font-bold ${status.className}`}>{status.label === 'Disponible' ? 'Libre' : status.label}</span>
                })}
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function BlocksManager({
  rooms,
  blocks,
  blockRoomId,
  blockMode,
  blockStart,
  blockEnd,
  blockReason,
  busy,
  setBlockRoomId,
  setBlockMode,
  setBlockStart,
  setBlockEnd,
  setBlockReason,
  onCreate,
  onDelete,
}: {
  rooms: Room[]
  blocks: { id: string; room_id: string; start_date: string; end_date: string; mode: BookingMode; reason: string }[]
  blockRoomId: string
  blockMode: BookingMode
  blockStart: string
  blockEnd: string
  blockReason: string
  busy: boolean
  setBlockRoomId: (value: string) => void
  setBlockMode: (value: BookingMode) => void
  setBlockStart: (value: string) => void
  setBlockEnd: (value: string) => void
  setBlockReason: (value: string) => void
  onCreate: (event: FormEvent<HTMLFormElement>) => void
  onDelete: (id: string) => void
}) {
  const selectedRoom = rooms.find((room) => room.id === blockRoomId)
  const availableModes = selectedRoom?.modes ?? ['stay', 'day']
  return (
    <section className="mt-7 rounded-2xl border border-[#eee5f0] bg-white p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-[#34263b]">Bloqueo manual de fechas</h2>
        <p className="mt-1 text-sm text-[#8b7d90]">Para mantenimiento, uso familiar o reservas externas.</p>
      </div>
      <form onSubmit={onCreate} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-medium text-[#756a79]">
          Ambiente
          <select required value={blockRoomId} onChange={(event) => setBlockRoomId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] bg-white px-3 py-2.5 text-sm">
            <option value="">Seleccionar</option>
            {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-[#756a79]">
          Modalidad
          <select value={blockMode} onChange={(event) => setBlockMode(event.target.value as BookingMode)} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] bg-white px-3 py-2.5 text-sm">
            {availableModes.map((mode) => <option key={mode} value={mode}>{mode === 'stay' ? 'Estadía' : 'Uso por el día'}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-[#756a79]">
          {blockMode === 'stay' ? 'Fecha de ingreso' : 'Fecha del bloqueo'}
          <input required type="date" min={todayDate()} value={blockStart} onChange={(event) => setBlockStart(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5 text-sm" />
        </label>
        {blockMode === 'stay' && (
          <label className="text-xs font-medium text-[#756a79]">
            Fecha de salida
            <input required type="date" min={blockStart || todayDate()} value={blockEnd} onChange={(event) => setBlockEnd(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5 text-sm" />
          </label>
        )}
        <label className="text-xs font-medium text-[#756a79]">
          Motivo
          <input value={blockReason} onChange={(event) => setBlockReason(event.target.value)} placeholder="Mantenimiento" className="mt-1.5 w-full rounded-xl border border-[#e8deeb] px-3 py-2.5 text-sm" />
        </label>
        <button type="submit" disabled={busy || rooms.length === 0} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#693879] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-2 lg:col-span-1">
          <Plus size={16} /> Bloquear fechas
        </button>
      </form>
      <div className="mt-5 space-y-2">
        {blocks.length === 0 && <p className="text-sm text-[#8b7d90]">No hay bloqueos manuales.</p>}
        {blocks.map((block) => (
          <div key={block.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#fbf7fc] px-4 py-3">
            <div className="text-sm">
              <span className="font-semibold text-[#493950]">{rooms.find((room) => room.id === block.room_id)?.name ?? 'Ambiente'}</span>
              <span className="ml-2 text-[#756a79]">
                {block.mode === 'day'
                  ? formatDate(block.start_date)
                  : `${formatDate(block.start_date)} — ${formatDate(block.end_date)}`}
              </span>
              {block.reason && <span className="ml-2 text-xs text-[#9a8d9e]">· {block.reason}</span>}
            </div>
            <button type="button" onClick={() => onDelete(block.id)} aria-label="Eliminar bloqueo" className="grid size-8 place-items-center rounded-full text-[#85525a] hover:bg-white">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
