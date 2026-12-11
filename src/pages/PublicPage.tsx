import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Handshake, House, MessageCircle, MousePointerClick, ShieldCheck, Sparkles, ThumbsUp, Users, X } from 'lucide-react'
import { DateRangeCalendar } from '../components/DateRangeCalendar'
import type { Availability, BookingMode, Room } from '../types'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import headerImage from '../assets/header.jpeg'
import logoImage from '../assets/Logo.png'
import monoambienteImage from '../assets/monoambiente/monoambiente1.png'
import garzonierImage from '../assets/garzonier/garzonier1.png'
import departamentoImage from '../assets/departamento/departamento1.png'
import casaImage from '../assets/casaalquilerestadia/casaalquilerestadia1.jpeg'
import quinchoOneImage from '../assets/quincho+piscina1/quincho+piscina1.jpeg'
import quinchoTwoImage from '../assets/quincho+piscina2/quincho+piscina1.jpeg'

type FormState = { name: string; phone: string; people: number; time: string; notes: string }
const emptyForm: FormState = { name: '', phone: '', people: 1, time: '', notes: '' }
const staticRooms: Room[] = [
  { id: 'garzonier', slug: 'garzonier', name: 'Garzonier', description: 'Un rinc\u00f3n pr\u00e1ctico, \u00edintimo y tranquilo para descansar.', capacity_min: 1, capacity_max: 3, day_capacity_min: null, day_capacity_max: null, modes: ['stay'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'monoambiente', slug: 'monoambiente', name: 'Monoambiente', description: 'Todo lo que necesitas para una estad\u00eda sencilla y acogedora.', capacity_min: 1, capacity_max: 3, day_capacity_min: null, day_capacity_max: null, modes: ['stay'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'departamento', slug: 'departamento', name: 'Departamento', description: 'Espacio completo para sentirte en casa desde el primer d\u00eda.', capacity_min: 1, capacity_max: 3, day_capacity_min: null, day_capacity_max: null, modes: ['stay'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'casa', slug: 'casa', name: 'Casa completa', description: 'Privacidad, amplitud y momentos para compartir en grupo.', capacity_min: 1, capacity_max: 10, day_capacity_min: 1, day_capacity_max: 25, modes: ['stay', 'day'], amenities: [], pricing: {}, active: true, created_at: '' },
  { id: 'quincho', slug: 'quincho', name: 'Quincho + Piscina', description: 'El escenario ideal para celebrar, conversar y disfrutar.', capacity_min: 1, capacity_max: 25, day_capacity_min: 1, day_capacity_max: 25, modes: ['day'], amenities: [], pricing: {}, active: true, created_at: '' },
]
const initialAvailability: Availability[] = []
const roomImages: Record<string, string> = {
  garzonier: garzonierImage,
  monoambiente: monoambienteImage,
  departamento: departamentoImage,
  casa: casaImage,
  quincho: quinchoOneImage,
  'quincho-2': quinchoTwoImage,
}
const galleryFiles = import.meta.glob('../assets/**/*.{png,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const galleryFolders: Record<string, string> = {
  garzonier: 'garzonier', monoambiente: 'monoambiente', departamento: 'departamento', casa: 'casaalquilerestadia', quincho: 'quincho+piscina1', 'quincho-2': 'quincho+piscina2',
}
function getGallery(roomId: string) {
  const folder = galleryFolders[roomId]
  return Object.entries(galleryFiles).filter(([path]) => path.includes(`/assets/${folder}/`)).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([, url]) => url)
}
function formatSelection(date: string) { return date ? new Intl.DateTimeFormat('es-BO', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)) : 'Por definir' }

export function PublicPage() {
  const [rooms, setRooms] = useState<Room[]>(staticRooms)
  const [availability, setAvailability] = useState<Availability[]>(initialAvailability)
  const [mode, setMode] = useState<BookingMode>('stay'); const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const [startDate, setStartDate] = useState(''); const [endDate, setEndDate] = useState(''); const [form, setForm] = useState<FormState>(emptyForm); const [submitted, setSubmitted] = useState(false); const [error, setError] = useState(''); const [galleryRoom, setGalleryRoom] = useState<Room | null>(null); const [galleryIndex, setGalleryIndex] = useState(0)
  function chooseMode(nextMode: BookingMode) { setMode(nextMode); setSelectedRoom(null); setStartDate(''); setEndDate(''); setSubmitted(false) }
  function chooseRoom(room: Room) { setSelectedRoom(room); setStartDate(''); setEndDate(''); setError(''); setSubmitted(false); window.setTimeout(() => document.getElementById('reserva')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40) }
  function openGallery(room: Room) { setGalleryRoom(room); setGalleryIndex(0) }
  const minPeople = selectedRoom ? (mode === 'day' ? selectedRoom.day_capacity_min ?? selectedRoom.capacity_min : selectedRoom.capacity_min) : 1
  const maxPeople = selectedRoom ? (mode === 'day' ? selectedRoom.day_capacity_max ?? selectedRoom.capacity_max : selectedRoom.capacity_max) : 25
  const arrivalMin = mode === 'stay' ? '12:00' : '08:00'
  const arrivalMax = '22:00'

  const quinchoRoom = rooms.find((room) => room.slug === 'quincho') ?? staticRooms.find((room) => room.slug === 'quincho')!

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return
    let active = true
    Promise.all([
      supabase.from('rooms').select('*').eq('active', true).order('name'),
      supabase.from('public_availability').select('*'),
    ]).then(([roomsResult, availabilityResult]) => {
      if (!active) return
      if (!roomsResult.error && roomsResult.data?.length) setRooms(roomsResult.data)
      if (!availabilityResult.error) setAvailability(availabilityResult.data ?? [])
    })
    return () => { active = false }
  }, [])

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedRoom || !startDate || (mode === 'stay' && !endDate)) return setError('Selecciona un ambiente y las fechas de tu visita.')
    if (mode === 'stay' && endDate <= startDate) return setError('La salida debe ser posterior al ingreso.')
    if (!form.name.trim() || !form.phone.trim()) return setError('Completa tu nombre, teléfono y cantidad de personas.')
    if (form.people < minPeople || form.people > maxPeople) return setError(`La cantidad de personas debe estar entre ${minPeople} y ${maxPeople}.`)
    if (form.time && (form.time < arrivalMin || form.time > arrivalMax)) return setError(`El horario de llegada debe estar entre ${arrivalMin} y ${arrivalMax}.`)

    const reservationEndDate = mode === 'day' ? startDate : endDate
    if (supabase && isSupabaseConfigured) {
      const result = await supabase.rpc('submit_public_reservation', {
        reservation_customer_name: form.name.trim(),
        reservation_customer_phone: form.phone.trim(),
        reservation_room_id: selectedRoom.id,
        reservation_mode: mode,
        reservation_start_date: startDate,
        reservation_end_date: reservationEndDate,
        reservation_people_count: form.people,
        reservation_entry_time: form.time || null,
        reservation_notes: form.notes.trim(),
      })
      if (result.error) return setError(result.error.message)
      const code = result.data?.[0]?.code ?? 'pendiente'
      const message = `Hola, quiero solicitar una reserva en Como en Casa. Código: ${code}. Ambiente: ${selectedRoom.name}. Modalidad: ${mode === 'stay' ? 'estadía' : 'área social'}. Fecha: ${startDate}${mode === 'stay' ? ` hasta ${endDate}` : ''}. Personas: ${form.people}. Nombre: ${form.name.trim()}. Teléfono: ${form.phone.trim()}.`
      window.open(`https://wa.me/59176836775?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
      setSubmitted(true)
      return
    }

    const message = `Hola, quiero solicitar una reserva en Como en Casa. Ambiente: ${selectedRoom.name}. Fecha: ${startDate}. Personas: ${form.people}. Nombre: ${form.name.trim()}.`
    window.open(`https://wa.me/59176836775?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
    setSubmitted(true)
  }
  return <div className={`site-shell ${selectedRoom ? "has-selection" : ""}`}>
    <header className="site-header"><a className="brand" href="#inicio" aria-label="Como en Casa, inicio"><img className="brand-logo" src={logoImage} alt="Como en Casa" /><span><strong>COMO EN CASA</strong><small>Descanso que se siente</small></span></a><nav className="main-nav"><a href="#hospedaje">Hospedaje</a><a href="#social">&Aacute;rea social</a><a href="#reserva">Reservar</a></nav><a className="header-contact" href="#reserva"><MessageCircle size={16} /> Consultar</a></header>
    <main>
      {galleryRoom && <div className="gallery-modal" role="dialog" aria-modal="true" aria-label={`Fotos de ${galleryRoom.name}`}><button className="gallery-close" type="button" onClick={() => setGalleryRoom(null)} aria-label="Cerrar galeria"><X size={22} /></button><div className="gallery-content"><div className="gallery-image-wrap"><img src={getGallery(galleryRoom.id)[galleryIndex] ?? roomImages[galleryRoom.id]} alt={`${galleryRoom.name}, foto ${galleryIndex + 1}`} /><button type="button" className="gallery-arrow gallery-prev" onClick={() => setGalleryIndex((index) => (index - 1 + getGallery(galleryRoom.id).length) % getGallery(galleryRoom.id).length)} aria-label="Foto anterior"><ChevronLeft size={22} /></button><button type="button" className="gallery-arrow gallery-next" onClick={() => setGalleryIndex((index) => (index + 1) % getGallery(galleryRoom.id).length)} aria-label="Foto siguiente"><ChevronRight size={22} /></button></div><div className="gallery-footer"><div><span className="eyebrow light">Galer&iacute;a</span><h2>{galleryRoom.name}</h2><p>Conoce cada rinc&oacute;n antes de enviar tu solicitud.</p></div><span>{galleryIndex + 1} / {getGallery(galleryRoom.id).length}</span></div><div className="gallery-thumbs">{getGallery(galleryRoom.id).map((image, index) => <button className={galleryIndex === index ? 'active' : ''} type="button" key={image} onClick={() => setGalleryIndex(index)}><img src={image} alt="" /></button>)}</div></div></div>}
      <section id="inicio" className="hero-section" style={{ backgroundImage: `linear-gradient(90deg, rgba(15, 52, 56, .92) 0%, rgba(15, 52, 56, .68) 48%, rgba(15, 52, 56, .18) 100%), url(${headerImage})` }}><div className="hero-copy"><span className="eyebrow light"><Sparkles size={14} /> Hospedaje y momentos compartidos</span><h1>Un lugar que<br /><em>se siente hogar.</em></h1><p>Ambientes pensados para descansar, celebrar y disfrutar sin complicaciones.</p><a className="primary-button light-button" href="#hospedaje">Elegir mi ambiente <ArrowRight size={17} /></a><div className="hero-note"><ShieldCheck size={17} /> Solicitudes sujetas a confirmaci&oacute;n</div></div><div className="hero-caption hero-caption-over-image"><span>COMO EN CASA</span><strong>Tu pr&oacute;xima pausa<br />empieza aqu&iacute;.</strong></div><a className="scroll-cue" href="#hospedaje"><span>Descubre tu espacio</span><ChevronDown size={17} /></a></section>
      <section className="trust-strip" id="como-funciona"><div className="trust-card trust-card-click"><span className="trust-animation click-animation"><MousePointerClick size={24} /><ThumbsUp size={19} /></span><span><strong>Simple y directo</strong><small>Reserva en pocos pasos</small></span></div><div className="trust-card trust-card-range"><span className="trust-animation range-animation"><b>1</b><i /><b>25</b></span><span><strong>Para estar a tu manera</strong><small>Espacios para 1 a 25 personas</small></span></div><div className="trust-card trust-card-handshake"><span className="trust-animation handshake-animation"><Handshake size={25} /></span><span><strong>Atenci&oacute;n personal</strong><small>Confirmamos cada solicitud</small></span></div></section>
      <section className="content-section" id="hospedaje"><div className="section-heading"><div><span className="eyebrow">Alquiler con hospedaje</span><h2>Descansa como en casa</h2></div><p>Primero selecciona el tipo de experiencia. Despu&eacute;s elige el ambiente que m&aacute;s te guste.</p></div><div className="choice-grid"><button className={`choice-card ${mode === 'stay' ? 'active' : ''}`} onClick={() => chooseMode('stay')} type="button"><span className="choice-index">01</span><span><strong>Alojamiento</strong><small>Para pasar la noche &middot; selecciona ingreso y salida</small></span><ArrowRight size={20} /></button><a className={`choice-card choice-card-link ${mode === 'day' ? 'active' : ''}`} href="#social" onClick={() => setMode('day')}><span className="choice-index">02</span><span><strong>&Aacute;rea social</strong><small>Para pasar el d&iacute;a &middot; elige una fecha</small></span><ArrowRight size={20} /></a></div><div className="selection-hint"><Check size={16} /> {mode === 'stay' ? 'Modalidad seleccionada: alojamiento por noche' : 'Puedes cambiar a &Aacute;rea social cuando quieras'}</div><div className="room-grid">{rooms.filter((room) => room.modes.includes('stay')).map((room, index) => <article className={`room-card room-${index + 1} ${selectedRoom?.id === room.id && mode === 'stay' ? 'selected' : ''}`} key={room.id}><div className="room-visual"><img src={roomImages[room.slug]} alt={`${room.name} de Como en Casa`} /><span className="room-number">0{index + 1}</span><button className="gallery-trigger" type="button" onClick={() => openGallery(room)}><Camera size={15} /> Ver fotos</button></div><div className="room-info"><div><h3>{room.name}</h3><p>{room.description}</p></div><div className="room-meta"><span><Users size={15} /> Hasta {room.capacity_max}</span><button type="button" onClick={() => { setMode('stay'); chooseRoom(room) }}>{selectedRoom?.id === room.id && mode === 'stay' ? 'Elegido' : 'Elegir'} <ArrowRight size={15} /></button></div></div></article>)}</div></section>
      <section className="content-section social-section" id="social"><div className="section-heading"><div><span className="eyebrow">Pasar el d&iacute;a &middot; &Aacute;rea social</span><h2>Comparte, disfruta, repite</h2></div><p>Quincho y piscina para crear buenos momentos durante el d&iacute;a. Aqu&iacute; solo necesitas seleccionar una fecha.</p></div><div className="selection-hint social-hint"><Check size={16} /> Modalidad seleccionada: &Aacute;rea social por el d&iacute;a</div><div className="room-grid">{[quinchoRoom, { ...quinchoRoom, id: 'quincho-2', name: 'Quincho + piscina 2' }].map((room, index) => <article className={`room-card room-${index + 1} ${selectedRoom?.id === room.id && mode === 'day' ? 'selected' : ''}`} key={room.id}><div className="room-visual"><img src={roomImages[room.id]} alt={`${room.name} de Como en Casa`} /><span className="room-number">0{index + 1}</span><button className="gallery-trigger" type="button" onClick={() => openGallery(room)}><Camera size={15} /> Ver fotos</button></div><div className="room-info"><div><h3>{room.name}</h3><p>{index === 0 ? 'Quincho, piscina y patio para compartir un d\u00eda especial.' : 'Un espacio amplio para disfrutar en familia o con amigos.'}</p></div><div className="room-meta"><span><Users size={15} /> Hasta 25 personas</span><button type="button" onClick={() => { setMode('day'); chooseRoom(room) }}>{selectedRoom?.id === room.id && mode === 'day' ? 'Elegido' : 'Elegir'} <ArrowRight size={15} /></button></div></div></article>)}</div></section>
      <section className="booking-section" id="reserva"><div className="booking-intro"><span className="eyebrow light">Tu reserva</span><h2>Hag&aacute;moslo<br /><em>realidad.</em></h2><p>Selecciona tus fechas y d&eacute;janos tus datos. Te contactaremos para confirmar disponibilidad.</p><div className="booking-step"><span>01</span><p><strong>Elige tu ambiente</strong><br />{selectedRoom ? selectedRoom.name : 'A\u00fan no seleccionado'}</p></div><div className="booking-step"><span>02</span><p><strong>Selecciona tus fechas</strong><br />{startDate ? `${formatSelection(startDate)}${mode === 'stay' ? `  ${formatSelection(endDate)}` : ''}` : 'A\u00fan no seleccionado'}</p></div></div><div className="booking-panel">{submitted ? <div className="success-state"><span className="success-icon"><Check size={27} /></span><span className="eyebrow">Solicitud recibida</span><h2>Gracias, {form.name.split(' ')[0]}!</h2><p>Tu solicitud para <strong>{selectedRoom?.name}</strong> qued&oacute; registrada de forma local. Cuando conectemos la base de datos, este paso enviar&aacute; autom&aacute;ticamente la reserva.</p><button className="primary-button" type="button" onClick={() => setSubmitted(false)}>Hacer otra solicitud</button></div> : <form onSubmit={submitBooking}><div className="panel-top"><span className="eyebrow">Completa tu solicitud</span><span className="required-note">* Campos obligatorios</span></div><div className="selected-summary"><span className="summary-icon"><House size={19} /></span><span><small>Ambiente seleccionado</small><strong>{selectedRoom?.name ?? 'Elige un ambiente arriba'}</strong></span><a href="#hospedaje">Cambiar ambiente</a></div><div className="calendar-wrap"><label>Fechas de tu visita <span>*</span></label><DateRangeCalendar roomId={selectedRoom?.id ?? 'none'} mode={mode} startDate={startDate} endDate={endDate} availability={availability} onChange={(start, end) => { setStartDate(start); setEndDate(end) }} /></div><div className="form-grid"><label>Nombre completo <span>*</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Jos&eacute; Luis M&aacute;rquez" /></label><label>Tel&eacute;fono / WhatsApp <span>*</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="" /></label><label>Personas <span>*</span><small className="capacity-help">Permitido: de {minPeople} a {maxPeople} personas.</small><input type="number" min={minPeople} max={maxPeople} value={form.people} onChange={(e) => { const value = Number(e.target.value); setForm({ ...form, people: Number.isFinite(value) ? Math.min(maxPeople, Math.max(minPeople, value)) : minPeople }) }} /></label><label>Hora de llegada <small>(opcional &middot; aproximada)</small><small className="capacity-help">Horario permitido: de {arrivalMin} a {arrivalMax}.</small><input type="time" min={arrivalMin} max={arrivalMax} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label></div><p className="schedule-note"><Clock3 size={16} /><span><strong>Horario aproximado de ingreso</strong> El horario de ingreso se coordina con la propietaria. La salida de estad&iacute;a es a las 10:00 a. m. La disponibilidad y cantidad de personas deben ser aprobadas.</span></p><label className="full-field">Cu&eacute;ntanos algo m&aacute;s <small>(opcional)</small><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Alguna consideraci&oacute;n especial..." /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button submit-button" type="submit">Enviar solicitud <ArrowRight size={17} /></button><p className="fine-print"><ShieldCheck size={14} /> Tu solicitud no confirma la reserva. Revisaremos disponibilidad contigo.</p></form>}</div></section>
    </main><footer className="site-footer"><div className="footer-brand"><img src={logoImage} alt="Como en Casa" /><div><strong>COMO EN CASA</strong><small>Descanso que se siente</small></div></div><div className="footer-location">2026 Como en Casa - Tarija, Bolivia</div><div className="social-links"><span>S&iacute;guenos</span><a href="https://www.facebook.com/profile.php?id=61591566301733" target="_blank" rel="noreferrer" aria-label="Facebook"><svg className="social-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h3V4h-3c-3.3 0-5 1.9-5 5v3H6v4h3v6h4v-6h3l1-4h-4V9c0-.7.3-1 1-1Z" /></svg></a><a href="https://www.instagram.com/comoencasatja/" target="_blank" rel="noreferrer" aria-label="Instagram"><svg className="social-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg></a><a href="https://www.tiktok.com/@comoencasatarija?is_from_webapp=1&sender_device=pc" target="_blank" rel="noreferrer" aria-label="TikTok"><svg className="social-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3v11.2a4.8 4.8 0 1 1-4-4.7v3.2a1.7 1.7 0 1 0 1 1.5V3h3c.4 2 1.5 3.1 3.5 3.6v3.1A7 7 0 0 1 14 8.5V14a4.8 4.8 0 1 1-3-4.5V6h3Z" /></svg></a></div><a className="footer-top" href="#inicio">Volver al inicio </a></footer>
  </div>
}











