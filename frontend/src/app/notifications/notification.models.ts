export type NotificationKind = 'BUDGET' | 'INVOICE_OVERDUE' | 'BILL_DUE' | 'RULE_FAILED';

interface Base<Kind extends NotificationKind, Data> {
  id: string;
  kind: Kind;
  /** The budget, invoice or recurring entry it is about. */
  subjectId: string;
  /** Its name at the time of the event. */
  label: string;
  data: Data;
  read: boolean;
  createdAt: string;
}

export type AppNotification =
  | Base<'BUDGET', { over: boolean; percent: number; threshold: number; limit: number }>
  | Base<'INVOICE_OVERDUE', { date: string; amount: number; currency: string }>
  | Base<'BILL_DUE', { date: string; amount: number; currency: string | null }>
  | Base<'RULE_FAILED', { date: string; reason: string }>;

export interface NotificationPage {
  items: AppNotification[];
  page: number;
  size: number;
  totalItems: number;
  unread: number;
}

export interface NotificationPreference {
  kind: NotificationKind;
  inApp: boolean;
  email: boolean;
}

export interface NotificationPreferences {
  emailAvailable: boolean;
  verifiedEmail: string | null;
  preferences: NotificationPreference[];
}
