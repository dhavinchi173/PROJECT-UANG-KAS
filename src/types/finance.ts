import type { Timestamp } from 'firebase/firestore';

export type ThemeMode = 'light' | 'dark' | 'system';
export type SavingsStrategy = 'conservative' | 'balanced' | 'goal_oriented' | 'flexible';
export type WalletType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'custom';
export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'opening_balance'
  | 'savings_contribution'
  | 'savings_withdrawal';
export type TransactionStatus = 'posted' | 'reversed';
export type TransactionSource = 'manual' | 'ai_text' | 'receipt_ocr' | 'recurring' | 'csv_import';
export type BudgetPeriod = 'daily' | 'weekly' | 'monthly' | 'annual';
export type GoalPriority = 'low' | 'medium' | 'high';
export type ScheduleType = 'daily' | 'weekly' | 'monthly';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export const DEFAULT_VISIBLE_WIDGETS = [
  'summary_cards',
  'cashflow_chart',
  'category_chart',
  'daily_limit',
  'goals_preview',
  'recent_transactions',
  'priorities',
] as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  theme: ThemeMode;
  savingsStrategy: SavingsStrategy;
  monthlyReserveTarget: number;
  developerCredit?: string;
  visibleWidgets?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Wallet {
  id: string;
  ownerId: string;
  name: string;
  type: WalletType;
  balance: number;
  openingBalance: number;
  institution?: string;
  isArchived: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  type: 'income' | 'expense';
  isEssential: boolean;
  createdAt?: Timestamp;
}

export interface Transaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  walletId: string;
  toWalletId?: string;
  goalId?: string;
  categoryId?: string;
  categoryName?: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  merchant?: string;
  description: string;
  paymentMethod?: string;
  source: TransactionSource;
  tags?: string[];
  idempotencyKey?: string;
  reversedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface Budget {
  id: string;
  ownerId: string;
  name: string;
  categoryId?: string;
  categoryName?: string;
  period: BudgetPeriod;
  monthKey: string; // YYYY-MM
  limitAmount: number;
  alertThreshold: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavingsGoal {
  id: string;
  ownerId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  priority: GoalPriority;
  scheduleType: ScheduleType;
  walletId?: string;
  description?: string;
  status: GoalStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RecurringRule {
  id: string;
  ownerId: string;
  name: string;
  type: 'income' | 'expense';
  amount: number;
  walletId: string;
  categoryId?: string;
  categoryName?: string;
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  status: 'active' | 'paused';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: Timestamp;
}

export interface ParsedTransactionDraft {
  type: 'income' | 'expense' | 'transfer';
  amount: number | null;
  categoryName: string;
  walletHint: string;
  toWalletHint?: string;
  merchant: string;
  description: string;
  date: string;
  confidence: 'high' | 'medium' | 'low';
  ambiguousNotes: string[];
}

export interface ReceiptExtraction {
  merchant: string;
  date: string | null;
  items: Array<{ name: string; qty: number; price: number }>;
  subtotal: number | null;
  tax: number | null;
  discount: number | null;
  grandTotal: number | null;
  paymentMethod: string;
  suggestedCategory: string;
  confidence: 'high' | 'medium' | 'low';
  uncertainFields: string[];
}

export interface AiRecommendationItem {
  title: string;
  situation: string;
  supportingData: string;
  suggestedAction: string;
  expectedImpact: string;
  assumptions: string;
  confidence: 'Tinggi' | 'Sedang' | 'Rendah';
  timeHorizon: string;
}

export type DisplayCurrency = 'IDR' | 'JPY' | 'USD';
export type FxFreshnessStatus = 'Live' | 'Updated recently' | 'Delayed' | 'Stale' | 'Offline';

export interface FxRatesResponse {
  status: FxFreshnessStatus;
  provider: string;
  sourceDate: string;
  fetchedAt: string;
  timezone: string;
  base: 'USD';
  rates: {
    IDR: number | null;
    JPY: number | null;
    USD: number;
  };
  cached: boolean;
  error?: string;
}

export interface FxHistoryPoint {
  date: string;
  rate: number;
}

export interface AppNotification {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  category: 'budget' | 'recurring' | 'social' | 'shared_savings' | 'system';
  isRead: boolean;
  linkView?: string;
  createdAt?: Timestamp;
}

export interface ExportRecord {
  id: string;
  ownerId: string;
  format: 'pdf' | 'xlsx' | 'csv' | 'json';
  scope: string;
  itemCount: number;
  fileName: string;
  createdAt?: Timestamp;
}

export interface WatchlistItem {
  id: string;
  ownerId: string;
  symbol: string;
  displayName: string;
  exchange: string;
  category: 'fx' | 'index' | 'stock' | 'commodity' | 'crypto';
  createdAt?: Timestamp;
}

export interface PublicProfile {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  interests?: string[];
  photoUrl?: string;
  showActivityStatus: boolean;
  updatedAt?: Timestamp;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  toName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Friendship {
  id: string;
  memberIds: string[];
  names: Record<string, string>;
  createdAt?: Timestamp;
}

export interface UserBlock {
  id: string;
  blockerUid: string;
  blockedUid: string;
  createdAt?: Timestamp;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  title: string;
  memberIds: string[];
  memberNames: Record<string, string>;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  replyToText?: string;
  createdAt?: Timestamp;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  content: string;
  category: 'tips' | 'milestone' | 'diskusi' | 'edukasi';
  visibility: 'public' | 'friends' | 'private';
  tags?: string[];
  likesCount: number;
  commentsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt?: Timestamp;
}

export interface ContentReport {
  id: string;
  reporterId: string;
  targetType: 'post' | 'comment' | 'user' | 'message';
  targetId: string;
  reason: string;
  createdAt?: Timestamp;
}

export type GroupRole = 'owner' | 'admin' | 'treasurer' | 'member' | 'viewer';
export type ContributionKind = 'commitment' | 'deposit' | 'withdrawal';
export type ContributionStatus = 'pending' | 'approved' | 'rejected' | 'reversed';

export interface SavingsGroup {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  currency: DisplayCurrency;
  targetAmount: number;
  approvedBalance: number;
  committedTotal: number;
  targetDate: string;
  memberIds: string[];
  status: 'active' | 'completed' | 'archived';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroupMember {
  id: string;
  groupId: string;
  uid: string;
  displayName: string;
  role: GroupRole;
  joinedAt?: Timestamp;
}

export interface GroupInvitation {
  id: string;
  groupId: string;
  groupName: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  role: GroupRole;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroupContribution {
  id: string;
  groupId: string;
  memberUid: string;
  memberName: string;
  kind: ContributionKind;
  amount: number;
  note: string;
  date: string;
  status: ContributionStatus;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface GroupAuditLog {
  id: string;
  groupId: string;
  actorUid: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt?: Timestamp;
}

export type AiSpecialist =
  | 'auto'
  | 'cashflow'
  | 'savings'
  | 'budget'
  | 'forecast'
  | 'fx'
  | 'market'
  | 'education';

export interface StructuredAiAdvice {
  specialist: string;
  summary: string;
  verifiedFacts: string[];
  calculatedMetrics: string[];
  estimates: string[];
  risksAndConstraints: string[];
  actionPlan: string[];
  assumptions: string;
  confidence: 'Tinggi' | 'Sedang' | 'Rendah';
  scenarios?: Array<{
    name: 'Konservatif' | 'Seimbang' | 'Berorientasi Target';
    monthlySavingsIDR: number;
    projected6MonthsIDR: number;
    note: string;
  }>;
}

export type ThemePresetId = 'light' | 'dark' | 'oled' | 'editorial' | 'burgundy' | 'custom';
export type AnimationQuality = 'off' | 'essential' | 'standard' | 'high' | 'cinematic';
export type DashboardDensity = 'compact' | 'comfortable';
export type SyncState = 'online' | 'offline' | 'syncing' | 'sync_failed' | 'updated';

export interface CustomThemeTokens {
  canvas: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  radiusPx: number;
  fontPreset: 'jakarta_dm' | 'mono_terminal' | 'editorial_jp' | 'archivo_inter';
  shadowStyle: 'flat' | 'subtle' | 'elevated';
  isDarkBase: boolean;
}

export interface WidgetLayoutItem {
  id: string;
  visible: boolean;
  span: 1 | 2;
  chartType?: 'bar' | 'area' | 'pie';
}

export interface StudioThemeRecord {
  id: string;
  ownerId: string;
  name: string;
  basePreset: ThemePresetId;
  category: string;
  tokens: CustomThemeTokens;
  widgetLayout: WidgetLayoutItem[];
  density: DashboardDensity;
  isFavorite?: boolean;
  schemaVersion: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ResearchNote {
  id: string;
  ownerId: string;
  title: string;
  category: 'cashflow' | 'savings' | 'macro' | 'micro' | 'fx' | 'market' | 'education' | 'briefing';
  agentId: string;
  period: string;
  summary: string;
  verifiedFacts: string[];
  calculatedMetrics: string[];
  estimates: string[];
  risks: string[];
  recommendations: string[];
  sources: Array<{ label: string; url: string; verification: 'VERIFIED' | 'UNVERIFIED'; timestamp?: string }>;
  tags: string[];
  confidence: 'Tinggi' | 'Sedang' | 'Rendah';
  modelVersion: string;
  personalNotes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AlertRule {
  id: string;
  ownerId: string;
  name: string;
  kind: 'fx_above' | 'fx_below' | 'savings_behind' | 'budget_pct';
  pair?: 'USDIDR' | 'JPYIDR' | 'USDJPY';
  thresholdValue: number;
  enabled: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AiUsageLog {
  id: string;
  ownerId: string;
  agentId: string;
  provider: string;
  dataScope: string;
  status: 'ok' | 'error';
  createdAt?: Timestamp;
}

export interface OfflineDraftTx {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  walletId: string;
  toWalletId?: string;
  categoryName?: string;
  description: string;
  date: string;
  createdAtIso: string;
}

export interface MacroFeedItem {
  id: string;
  title: string;
  publisher: string;
  country: string;
  url: string;
  publishedAt: string;
  retrievedAt: string;
  category: string;
  impact: 'High Impact' | 'Medium Impact' | 'Low Impact' | 'Informational';
  sentiment: 'Positive' | 'Negative' | 'Neutral' | 'Uncertain';
  verification: 'VERIFIED' | 'UNVERIFIED';
  summary: string;
}

export interface AiProviderStatus {
  id: 'gemini' | 'anthropic' | 'elevenlabs' | 'higgsfield' | 'market_data' | 'supabase';
  name: string;
  role: string;
  available: boolean;
  mode: 'live' | 'unconfigured' | 'fallback';
  note: string;
}

export interface ReceiptEvidenceRecord {
  id: string;
  ownerId: string;
  linkedTxId?: string;
  merchant: string;
  docDate: string | null;
  docTime: string | null;
  referenceNumber: string | null;
  currency: 'IDR' | 'JPY' | 'USD' | null;
  subtotal: number | null;
  tax: number | null;
  discount: number | null;
  serviceFee: number | null;
  grandTotal: number | null;
  paymentMethod: string | null;
  suggestedType: 'income' | 'expense' | 'transfer';
  suggestedCategory: string;
  ocrEngine: 'tesseract_local' | 'hybrid_ocr_ai' | 'gemini_vision';
  rawTextExcerpt: string;
  imageFingerprint: string;
  verificationState: 'extracted_unverified' | 'user_confirmed';
  createdAt?: Timestamp;
}

export type FamilyPrivacyScope = 'private' | 'family_visible' | 'shared_goal';

export interface FamilyMemberPermissions {
  uid: string;
  groupId: string;
  privacyScope: FamilyPrivacyScope;
  canViewGoals: boolean;
  canViewContributions: boolean;
  canContribute: boolean;
  canViewDashboard: boolean;
  canComment: boolean;
  canReceiveNotifications: boolean;
  canExportReport: boolean;
  sharePersonalBalanceSummary: boolean;
  revokedAt?: Timestamp | null;
  updatedAt?: Timestamp;
}

export interface FamilyFeedPost {
  id: string;
  groupId: string;
  authorUid: string;
  authorName: string;
  kind: 'milestone' | 'contribution' | 'reminder' | 'update';
  content: string;
  likesCount: number;
  createdAt?: Timestamp;
}

export interface DesignProposalVersion {
  id: string;
  command: string;
  title: string;
  rationale: string;
  tokens: CustomThemeTokens;
  density: DashboardDensity;
  createdAtIso: string;
}

export type AppView =
  | 'dashboard'
  | 'transactions'
  | 'scanner'
  | 'wallets'
  | 'budgets'
  | 'savings'
  | 'shared_savings'
  | 'social'
  | 'messaging'
  | 'analytics'
  | 'global_finance'
  | 'ai'
  | 'notebook'
  | 'studio'
  | 'lab'
  | 'data_center'
  | 'settings';

