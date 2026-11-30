/** Platform business rules. Stored in `platform_settings` and overridable by admins. */
export interface PlatformSettings {
  /** CLP per estimated hour of cleaning */
  hourRate: number;
  /** client fee on marketplace bookings */
  clientFeePct: number;
  /** client fee on recurring bookings */
  recurringFeePct: number;
  /** client fee when the host brings their own cleaner */
  byocFeePct: number;
  /** commission taken from the cleaner's service price (marketplace/direct) */
  cleanerCommissionPct: number;
  /** surcharge on base price when booking with less than `urgentWithinHours` notice */
  urgencyPct: number;
  urgentWithinHours: number;
  /** equipment/products brought by the cleaner */
  cleanerEquipmentPct: number;
  /** hours the client has to approve or dispute after submission; then funds auto-release */
  reviewHours: number;
  /** a dispute with no agreement after this many hours escalates to support automatically */
  autoEscalateHours: number;
  /** client can cancel for free up to this many hours before start */
  freeCancelHours: number;
  /** share of the booking charged when the client cancels late (paid mostly to the cleaner) */
  lateCancelPct: number;
  /** urgency bonus (share of cleanerPay) when a cleaner cancels late and the job is re-posted */
  lateCleanerCancelBonusPct: number;
  /** support reassigning a failed job adds this bonus to attract a replacement */
  reassignBonusPct: number;
  /** cleaners may check in this many minutes before the start time */
  checkInEarlyMinutes: number;
  /** PSP card authorizations expire; authorize at most this many days before the job */
  authorizeDaysBefore: number;
}

export const DEFAULT_SETTINGS: PlatformSettings = {
  hourRate: 7500,
  clientFeePct: 0.08,
  recurringFeePct: 0.05,
  byocFeePct: 0.04,
  cleanerCommissionPct: 0.12,
  urgencyPct: 0.2,
  urgentWithinHours: 24,
  cleanerEquipmentPct: 0.1,
  reviewHours: 24,
  autoEscalateHours: 48,
  freeCancelHours: 24,
  lateCancelPct: 0.5,
  lateCleanerCancelBonusPct: 0.1,
  reassignBonusPct: 0.15,
  checkInEarlyMinutes: 60,
  authorizeDaysBefore: 5,
};
