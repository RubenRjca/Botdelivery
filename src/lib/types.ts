export type UserRole = 'cliente' | 'comercio' | 'motorizado' | 'admin';
export type AccountStatus = 'pending_verification' | 'active' | 'suspended' | 'blocked_mora';
export type ServiceRoute = 'compras' | 'comida_rapida' | 'encomiendas' | 'consultas';
export type OrderStatus =
  | 'pending_payment_review'
  | 'searching_courier'
  | 'assigned'
  | 'arrived_pickup'
  | 'discrepancy_check'
  | 'in_transit'
  | 'delivered'
  | 'cancelled';
export type CourierAvailability = 'disponible' | 'en_ruta' | 'ocupado';
export type AssignmentMode = 'gps_proximity' | 'rotative_turns';
export type SettlementStatus = 'pending' | 'submitted' | 'approved' | 'rejected' | 'overdue';

export interface ProfileSummary {
  id: string;
  email: string;
  full_name: string;
  phone_masked: string;
  phone_verified: boolean;
  role: UserRole;
  status: AccountStatus;
  avatar_url?: string | null;
  last_activity_at: string;
  created_at: string;
}

export interface MerchantInfo {
  id: string;
  owner_id: string;
  business_name: string;
  category: string;
  written_address: string | null;
  latitude: number | null;
  longitude: number | null;
  map_link: string | null;
  pago_movil_bank: string | null;
  pago_movil_phone: string | null;
  pago_movil_doc_masked: string | null;
  bank_transfer_info: string | null;
  is_profile_complete: boolean;
  is_approved: boolean;
  total_dispatches: number;
}

export interface CourierInfo {
  id: string;
  user_id: string;
  cedula_masked: string;
  vehicle_brand_model: string;
  vehicle_year: number;
  vehicle_plate: string;
  kyc_status: AccountStatus;
  availability: CourierAvailability;
  current_lat: number | null;
  current_lng: number | null;
  last_location_at: string | null;
  total_completed_deliveries: number;
  mora_blocked: boolean;
  mora_reason: string | null;
}

export interface TariffConfig {
  id: number;
  currency_code: string;
  bcv_rate: number;
  base_fee: number;
  per_km_fee: number;
  rain_mode_active: boolean;
  rain_multiplier: number;
  assignment_mode: AssignmentMode;
  pickup_speed_kmh: number;
  pickup_grace_seconds: number;
  daily_cutoff_hour: number;
  settlement_deadline_hour: number;
}

export interface TariffZone {
  id: string;
  name: string;
  fixed_fee: number;
  center_lat: number;
  center_lng: number;
  radius_km: number;
  is_active: boolean;
}

export interface OrderStopView {
  id: string;
  stop_index: number;
  customer_name: string;
  customer_phone_masked: string;
  customer_phone?: string | null;
  delivery_address_masked: string;
  delivery_address?: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_notes: string | null;
  stop_fee: number;
  status: string;
  whatsapp_prealert_url?: string | null;
}

export interface OrderView {
  id: string;
  order_code: string;
  source_type: 'client_app' | 'merchant_bot';
  service_route: ServiceRoute;
  client_id: string | null;
  merchant_id: string | null;
  courier_id: string | null;
  status: OrderStatus;
  package_count: number;
  confirmed_package_count: number | null;
  discrepancy_reported: boolean;
  discrepancy_status: string | null;
  discrepancy_note: string | null;
  pickup_name: string;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  customer_name: string;
  customer_phone_masked: string;
  customer_phone?: string | null;
  delivery_address_masked: string;
  delivery_address?: string | null;
  delivery_lat: number;
  delivery_lng: number;
  delivery_notes: string | null;
  items_description: string | null;
  payment_method_to_merchant: string | null;
  payment_proof_path: string | null;
  payment_verified_by_merchant: boolean;
  distance_km: number;
  base_delivery_fee: number;
  rain_bonus_fee: number;
  total_delivery_fee: number;
  courier_share: number;
  platform_share: number;
  pickup_eta_seconds: number | null;
  pickup_deadline_at: string | null;
  reassignment_count: number;
  assigned_at: string | null;
  arrived_pickup_at: string | null;
  departed_pickup_at: string | null;
  delivered_at: string | null;
  created_at: string;
  stops?: OrderStopView[];
  whatsapp_prealert_url?: string | null;
  pii_sealed_for_courier?: boolean;
}
