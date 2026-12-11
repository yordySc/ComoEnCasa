export type BookingMode = 'stay' | 'day'
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled'
export type DayRateType = 'person' | 'flat'

export type RoomPricing = {
  stay_per_person?: Record<string, number>
  stay_extra_person?: number
  day_rate_type?: DayRateType
  day_per_person?: number
  day_flat?: number
}

export type Room = {
  id: string
  slug: string
  name: string
  description: string
  location: string
  rules?: string
  capacity_min: number
  capacity_max: number
  day_capacity_min: number | null
  day_capacity_max: number | null
  modes: BookingMode[]
  amenities: string[]
  pricing: RoomPricing
  active: boolean
  created_at: string
}

export type RoomPhoto = {
  id: string
  room_id: string
  path: string
  alt: string
  sort_order: number
  created_at: string
}

export type Reservation = {
  id: string
  code: string
  customer_name: string
  customer_phone: string
  room_id: string
  mode: BookingMode
  start_date: string
  end_date: string
  people_count: number
  entry_time: string | null
  notes: string
  estimated_total: number | null
  status: BookingStatus
  created_at: string
  confirmed_at: string | null
  cancelled_at: string | null
}

export type Availability = {
  room_id: string
  start_date: string
  end_date: string
  mode: BookingMode
  source: 'reservation' | 'block'
}

export type BusinessSettings = {
  id: number
  whatsapp_number: string
  address: string
  day_start_time: string
  day_end_time: string
  day_base_hours: number
  day_base_price: number
  day_extra_hour_price: number
  cleaning_fee: number
  guarantee_amount: number
  advance_percentage: number
  advance_min_hours: number
  advance_non_refundable: boolean
  request_message_note: string
  request_message_template: string
  updated_at: string
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

type RoomInsert = Omit<Room, 'id' | 'created_at'> & { id?: string; created_at?: string }
type PhotoInsert = Omit<RoomPhoto, 'id' | 'created_at'> & { id?: string; created_at?: string }
type ReservationInsert = Pick<
  Reservation,
  | 'customer_name'
  | 'customer_phone'
  | 'room_id'
  | 'mode'
  | 'start_date'
  | 'end_date'
  | 'people_count'
  | 'entry_time'
  | 'notes'
  | 'estimated_total'
> &
  Partial<
    Pick<
      Reservation,
      'id' | 'code' | 'status' | 'created_at' | 'confirmed_at' | 'cancelled_at'
    >
  >

export type Database = {
  public: {
    Tables: {
      admin_users: Table<
        { id: string; created_at: string },
        { id: string; created_at?: string },
        Partial<{ id: string; created_at: string }>
      >
      rooms: Table<Room, RoomInsert, Partial<Omit<Room, 'id'>>>
      room_photos: Table<RoomPhoto, PhotoInsert, Partial<Omit<RoomPhoto, 'id'>>>
      reservations: Table<Reservation, ReservationInsert, Partial<Omit<Reservation, 'id'>>>
      date_blocks: Table<
        {
          id: string
          room_id: string
          start_date: string
          end_date: string
          mode: BookingMode
          reason: string
          created_at: string
        },
        {
          id?: string
          room_id: string
          start_date: string
          end_date: string
          mode: BookingMode
          reason: string
        },
        Partial<{
          room_id: string
          start_date: string
          end_date: string
          mode: BookingMode
          reason: string
        }>
      >
      business_settings: Table<BusinessSettings, Partial<BusinessSettings>, Partial<BusinessSettings>>
      availability_events: Table<
        { id: number; room_id: string; updated_at: string },
        { id?: number; room_id: string; updated_at?: string },
        Partial<{ room_id: string; updated_at: string }>
      >
    }
    Views: {
      public_availability: {
        Row: Availability
        Relationships: []
      }
    }
    Functions: {
      submit_public_reservation: {
        Args: {
          reservation_customer_name: string
          reservation_customer_phone: string
          reservation_room_id: string
          reservation_mode: string
          reservation_start_date: string
          reservation_end_date: string
          reservation_people_count: number
          reservation_entry_time: string | null
          reservation_notes: string
        }
        Returns: { code: string }[]
      }
      confirm_reservation: {
        Args: { reservation_id: string }
        Returns: undefined
      }
      create_date_block: {
        Args: {
          block_room_id: string
          block_start_date: string
          block_end_date: string
          block_mode: BookingMode
          block_reason: string
        }
        Returns: undefined
      }
      delete_date_block: {
        Args: { block_id: string }
        Returns: undefined
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
