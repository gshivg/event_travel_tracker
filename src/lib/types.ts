export type Role = "admin" | "coordinator" | "volunteer";
export type PlaceKind = "airport" | "station" | "hotel" | "guest_house" | "campus" | "hostel" | "venue" | "other";
export type StayStatus = "planned" | "booked" | "checked_in" | "checked_out" | "cancelled";
export type FlightDirection = "arrival" | "departure";
export type TransferKind = "pickup" | "drop" | "local";
export type TransferStatus = "planned" | "dispatched" | "at_pickup" | "in_transit" | "completed" | "cancelled";
export type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskCategory = "accommodation" | "air" | "road" | "general";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: Role;
  active: boolean;
  created_at: string;
}

export interface AllowedEmail {
  email: string;
  role: Role;
  full_name: string | null;
  created_at: string;
}

export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  code: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  contact_phone: string | null;
  notes: string | null;
}

export interface Settings {
  event_name: string;
  buggy_incharge_id?: string | null;
  traffic_buffer_pct: number;
  fixed_buffer_min: number;
  airport_reporting_min: number;
  arrival_exit_min: number;
  driver_lead_min: number;
  /** Printed on every guest itinerary (migration 008), e.g. student volunteer and faculty coordinator. */
  itinerary_contacts?: ItineraryContact[];
}

export interface ItineraryContact {
  role: string;
  name: string;
  phone: string;
}

export interface Dignitary {
  id: string;
  full_name: string;
  designation: string | null;
  organization: string | null;
  category: string | null;
  diet: string | null;
  accessibility: string | null;
  protocol_notes: string | null;
  notes: string | null;
  liaison_id: string | null;
  /** Faculty contact for this guest (migration 009), besides the student liaison. */
  faculty_name?: string | null;
  faculty_phone?: string | null;
  /** The travel team books/arranges this person's travel (flights, cars). */
  manage_travel: boolean;
  /** The travel team books/arranges this person's accommodation. */
  manage_stay: boolean;
  created_at: string;
}

export interface DignitaryContact {
  dignitary_id: string;
  phone: string | null;
  email: string | null;
  alt_contact_name: string | null;
  alt_contact_phone: string | null;
}

export interface Stay {
  id: string;
  dignitary_id: string;
  place_id: string | null;
  room_number: string | null;
  check_in: string | null;
  check_out: string | null;
  status: StayStatus;
  sharing_with: string | null;
  notes: string | null;
}

export interface Flight {
  id: string;
  dignitary_id: string;
  direction: FlightDirection;
  flight_number: string;
  airline: string | null;
  origin: string | null;
  destination: string | null;
  airport_id: string | null;
  terminal: string | null;
  scheduled_dep: string | null;
  scheduled_arr: string | null;
  estimated_dep: string | null;
  estimated_arr: string | null;
  live_status: string | null;
  live_checked_at: string | null;
  pnr: string | null;
  /** Seat number, e.g. 12A (migration 011). */
  seat?: string | null;
  ticket_path: string | null;
  notes: string | null;
}

export interface Vehicle {
  id: string;
  /** Optional since migration 010: a vendor's car can be added before its number is known. */
  reg_number: string | null;
  vehicle_type: string | null;
  capacity: number | null;
  driver_name: string | null;
  driver_phone: string | null;
  /** Old free-text vendor, kept for data entered before migration 007. */
  vendor: string | null;
  vendor_id?: string | null;
  notes: string | null;
  active: boolean;
}

export interface CabVendor {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  alt_phone: string | null;
  email: string | null;
  notes: string | null;
}

export interface Transfer {
  id: string;
  dignitary_id: string;
  flight_id: string | null;
  kind: TransferKind;
  from_place_id: string | null;
  to_place_id: string | null;
  pickup_at: string | null;
  dispatch_at: string | null;
  reach_by: string | null;
  travel_min: number | null;
  distance_km: number | null;
  auto_schedule: boolean;
  /** Which times are relevant for this trip (shown on cards, sheets and messages). */
  show_pickup: boolean;
  show_drop: boolean;
  show_dispatch: boolean;
  vehicle_id: string | null;
  /** Cab vendor the trip is booked with (migration 007). */
  vendor_id?: string | null;
  escort_id: string | null;
  status: TransferStatus;
  notes: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  due_at: string | null;
  dignitary_id: string | null;
  assignee_id: string | null;
  created_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  /** Set on tasks created automatically (group-trip / e-buggy in-charges). */
  source?: string | null;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string | null;
  body: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Reminder {
  id: string;
  title: string;
  notes: string | null;
  remind_at: string;
  created_by: string;
  people: string[];
  done_at: string | null;
  done_by: string | null;
  created_at: string;
}

export type GroupTripStatus = "planned" | "confirmed" | "done" | "cancelled";

export interface NamePhone {
  name: string;
  phone: string | null;
}

/** A bus run for a group (e.g. students to the banquet) and the people in charge of it. */
export interface GroupTrip {
  id: string;
  title: string;
  status: GroupTripStatus;
  starts_at: string | null;
  return_at: string | null;
  from_place_id: string | null;
  to_place_id: string | null;
  buses_needed: number | null;
  seats_each: number | null;
  passengers: string | null;
  vehicle_ids: string[];
  incharge_ids: string[];
  other_incharges: NamePhone[];
  notes: string | null;
  /** Vendor supplying the buses (migration 013). */
  vendor_id?: string | null;
}

/** An outing or function for guests (Ganga Aarti visit, banquet), which can go on their itinerary. */
export interface EventItem {
  id: string;
  title: string;
  starts_at: string | null;
  ends_at: string | null;
  /** Venue. */
  place_id: string | null;
  /** When and where guests gather (or the bus leaves). */
  meet_at: string | null;
  meet_place_id: string | null;
  /** The group trip (buses) for it, if any. */
  group_trip_id: string | null;
  /** Ticked by default in every guest's itinerary. */
  for_all: boolean;
  /** Printed on itineraries: dress code, what to bring. */
  guest_note: string | null;
  /** Team only; never printed for guests. */
  notes: string | null;
  created_at: string;
}

export type BuggyStatus = "available" | "busy" | "off";

export interface BuggyRoute {
  id: string;
  name: string;
  color: string;
  stops: string[];
  geometry: [number, number][] | null;
  km: number | null;
  notes: string | null;
}

export interface Buggy {
  id: string;
  name: string;
  driver_name: string | null;
  driver_phone: string | null;
  seats: number | null;
  status: BuggyStatus;
  route_id: string | null;
  notes: string | null;
  last_lat: number | null;
  last_lng: number | null;
  last_accuracy: number | null;
  last_seen_at: string | null;
}

export interface ActivityEntry {
  id: number;
  actor_name: string | null;
  entity: string;
  entity_id: string | null;
  action: string;
  summary: string | null;
  changed: string[] | null;
  created_at: string;
}

export const LABELS = {
  role: { admin: "Admin", coordinator: "Coordinator", volunteer: "Volunteer" },
  placeKind: {
    airport: "Airport",
    station: "Railway station",
    hotel: "Hotel",
    guest_house: "Guest house",
    campus: "Campus",
    hostel: "Hostel / Bhawan",
    venue: "Hall / venue",
    other: "Other",
  },
  stayStatus: {
    planned: "Planned",
    booked: "Booked",
    checked_in: "Checked in",
    checked_out: "Checked out",
    cancelled: "Cancelled",
  },
  transferKind: { pickup: "Pickup (arrival)", drop: "Drop (departure)", local: "Local trip" },
  transferStatus: {
    planned: "Planned",
    dispatched: "Driver dispatched",
    at_pickup: "At pickup point",
    in_transit: "Guest in car",
    completed: "Completed",
    cancelled: "Cancelled",
  },
  taskStatus: { todo: "To do", in_progress: "In progress", blocked: "Blocked", done: "Done" },
  taskPriority: { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" },
  taskCategory: { accommodation: "Accommodation", air: "Air", road: "Road", general: "General" },
  direction: { arrival: "Arrival", departure: "Departure" },
  groupTripStatus: { planned: "Planned", confirmed: "Confirmed", done: "Done", cancelled: "Cancelled" },
  buggyStatus: { available: "Available", busy: "Carrying people", off: "Off duty" },
} as const;
