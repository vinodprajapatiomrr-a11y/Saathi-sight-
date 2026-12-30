export type PageId = 'home' | 'volunteer' | 'how' | 'about';
export type ScanCategory = 'medicine' | 'money' | 'document' | 'other' | 'unsure';
export type AppLanguage = 'en' | 'hi';
export type TextSize = 'normal' | 'large' | 'xlarge';

export interface UserPreferences {
  language: AppLanguage;
  highContrastDark: boolean;
  autoSpeak: boolean;
  speechRate: number;
  textSize: TextSize;
}

export interface HelperContact {
  name: string;
  phone: string;
}

export interface ScanResult {
  category: ScanCategory;
  categoryLabel: string;
  text: string;
  spokenText: string;
  language: AppLanguage;
  timestamp: number;
  previewDataUrl?: string;
  audioUrl?: string;
  kind?: 'scan' | 'find';
  detectedType?: 'general' | 'clothes' | 'bill';
  targetObject?: string;
  findFound?: boolean;
}

export type VolunteerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface VolunteerProfile {
  uid: string;
  name: string;
  email: string;
  languages: string[];
  agreedToSafety: boolean;
  status: VolunteerStatus;
  available: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CallRequestStatus =
  | 'searching'
  | 'accepted'
  | 'ended'
  | 'expired'
  | 'cancelled';

export interface CallRequestDoc {
  id: string;
  callerId: string;
  callerName: string;
  language: AppLanguage;
  callerPeerId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPeerId: string;
  status: CallRequestStatus;
  endedBy: string;
  createdAt?: unknown;
  acceptedAt?: unknown;
  updatedAt?: unknown;
  expiresAt?: { toMillis?: () => number; seconds?: number };
}

export type ReportReason =
  | 'rude_behavior'
  | 'safety_concern'
  | 'wrong_advice'
  | 'other';

export interface SafetyReportDoc {
  id: string;
  reporterId: string;
  reportedVolunteerId: string;
  reportedVolunteerName: string;
  requestId: string;
  reason: ReportReason;
  details: string;
  status: 'open' | 'reviewed';
  createdAt?: unknown;
  updatedAt?: unknown;
}
