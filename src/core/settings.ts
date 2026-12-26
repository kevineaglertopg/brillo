/** Platform business rules. Stored in `platform_settings` and overridable by admins. */
export interface PlatformSettings {
  /** CLP per estimated hour of cleaning */
  hourRate: number;
  /** client fee on marketplace bookings */
  clientFeePct: number;
  /** client fee on the first `newPairJobs` cleanings with each new cleaner: it pays for vetting and the guarantee */
  newPairFeePct: number;
  newPairJobs: number;
  /** smallest client fee per cleaning, in CLP. Not applied when the host brings their own cleaner */
  minFeeClp: number;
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
  /** with no check-in this many minutes after the start, the client can report a no-show or cancel for free */
  noShowMinutes: number;
  /** a cleaning still not submitted this many hours after it should have ended: the client can open a claim */
  unfinishedHours: number;
  /**
   * PSP card holds expire after 7 days. Payment is requested this many days before the job,
   * so that the hold also covers the cleaning, the review and the negotiation of a claim.
   */
  authorizeDaysBefore: number;
  /** a scheduled cleaning still unpaid this many hours before start: remind the client, then release it */
  payReminderHours: number;
  payDeadlineHours: number;
  /** a hold this old that is not settled yet is charged, so it never expires while a case is open */
  holdMaxDays: number;

  // ── retention: make staying on the platform worth more than leaving it ──
  /** cleaner commission tiers by track record (highest qualifying tier wins) */
  loyaltyTiers: LoyaltyTier[];
  /** a cleaner who has completed this many jobs for the same host gets `repeatClientCommissionPct` with that host */
  repeatClientJobs: number;
  repeatClientCommissionPct: number;
  /** payouts released before this hour (Chile time) are transferred the same day; later ones by noon the next day */
  payoutCutoffHour: number;
  /**
   * Client levels earned by usage, free and not advertised: completed turns in the last
   * `clientLevelWindowDays` days. A level is kept while the client still reaches its
   * threshold over `clientLevelKeepDays` days, so a slow month does not take it away.
   */
  clientPlusTurns: number;
  clientProTurns: number;
  clientLevelWindowDays: number;
  clientLevelKeepDays: number;
  /** let clients pay by bank transfer (the money then sits in Naki's account). Off for the pilot: card only */
  transferPayments: boolean;
  /** points off the client fee for accounts enabled by an admin that prepay by bank transfer (offices, property managers) */
  prepayFeeDiscountPct: number;
  /** replacement guarantee: a paid job with no cleaner this many hours before start (by client level) gets a bigger bonus and staff is alerted */
  replacementBoostHours: number;
  replacementBoostHoursPlus: number;
  replacementBoostHoursPro: number;
  replacementBoostBonusPct: number;
  /** a direct request the chosen cleaner has not answered this many hours before start opens to other cleaners */
  directRequestTimeoutHours: number;
  /** admin alert: host–cleaner pairs with at least `churnMinJobs` completed jobs that stopped booking for `churnAlertDays` */
  churnMinJobs: number;
  churnAlertDays: number;
  /** "before" photos the cleaner must upload before checking in (they protect the cleaner against false claims) */
  minBeforePhotos: number;
  /** hide phone numbers, emails and WhatsApp links in booking chats between hosts and cleaners */
  maskContactsInChat: boolean;
  /**
   * Garantía Naki (a proposal until Kevin and the lawyer confirm it): what Naki pays
   * the client per event for damage or a proven theft, before any insurance exists.
   */
  damageGuaranteeCapClp: number;
  /** share of each completed booking's total set aside for the guarantee fund (0.02 = 2 %) */
  guaranteeReservePct: number;
}

export interface LoyaltyTier {
  key: string;
  label: string;
  minJobs: number;
  /** null: not required */
  minReliabilityPct: number | null;
  minRating: number | null;
  commissionPct: number;
}

export const DEFAULT_SETTINGS: PlatformSettings = {
  hourRate: 7500,
  clientFeePct: 0.1,
  newPairFeePct: 0.15,
  newPairJobs: 3,
  minFeeClp: 2500,
  recurringFeePct: 0.08,
  byocFeePct: 0.08,
  cleanerCommissionPct: 0.1,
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
  noShowMinutes: 30,
  unfinishedHours: 2,
  authorizeDaysBefore: 3,
  payReminderHours: 48,
  payDeadlineHours: 24,
  holdMaxDays: 6,

  loyaltyTiers: [
    { key: 'inicial', label: 'Inicial', minJobs: 0, minReliabilityPct: null, minRating: null, commissionPct: 0.1 },
    { key: 'plata', label: 'Plata', minJobs: 20, minReliabilityPct: 90, minRating: 4.5, commissionPct: 0.07 },
    { key: 'oro', label: 'Oro', minJobs: 60, minReliabilityPct: 95, minRating: 4.7, commissionPct: 0.05 },
  ],
  repeatClientJobs: 3,
  repeatClientCommissionPct: 0.05,
  payoutCutoffHour: 18,
  clientPlusTurns: 4,
  clientProTurns: 10,
  clientLevelWindowDays: 30,
  clientLevelKeepDays: 60,
  transferPayments: false,
  prepayFeeDiscountPct: 0.03,
  replacementBoostHours: 12,
  replacementBoostHoursPlus: 24,
  replacementBoostHoursPro: 36,
  replacementBoostBonusPct: 0.25,
  directRequestTimeoutHours: 18,
  churnMinJobs: 3,
  churnAlertDays: 21,
  minBeforePhotos: 1,
  maskContactsInChat: true,
  damageGuaranteeCapClp: 300_000,
  guaranteeReservePct: 0.02,
};
