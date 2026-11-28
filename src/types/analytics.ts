export type NavSection =
  | 'overview'
  | 'analytics'
  | 'clients'
  | 'revenue'
  | 'reports'
  | 'settings';

export type MetricType = 'revenue' | 'conversion';
export type Timeframe = '7D' | '30D' | '12M' | 'ALL';

export type ActivityStatus = 'Completed' | 'Pending' | 'In review';

export type ChannelName =
  | 'Organic'
  | 'Paid'
  | 'Direct'
  | 'Partner'
  | 'Referral';

export interface SparklinePoint {
  label: string;
  value: number;
}

export interface KpiCardData {
  id: 'revenue' | 'active_users' | 'conversion';
  title: string;
  periodLabel: string;
  formattedValue: string;
  deltaLabel: string;
  deltaContext: string;
  trendDirection: 'up' | 'down';
  sparkline: SparklinePoint[];
  unitPrefix?: string;
  unitSuffix?: string;
}

export interface PerformancePoint {
  label: string;
  fullLabel: string;
  value: number;
  priorValue: number;
}

export interface PerformanceSeries {
  headlineValue: string;
  headlineLabel: string;
  deltaText: string;
  deltaPositive: boolean;
  points: PerformancePoint[];
}

export interface ChannelMixItem {
  channel: ChannelName;
  amount: number;
  percentage: number;
  accounts: number;
  colorClass: string;
  barHex: string;
}

export interface ClientActivityRow {
  id: string;
  clientName: string;
  company: string;
  email: string;
  status: ActivityStatus;
  channel: ChannelName;
  amount: number;
  updatedAt: string;
  planTier: string;
}

export interface AnalyticsDataset {
  name: string;
  kpis: KpiCardData[];
  performance: Record<MetricType, Partial<Record<Timeframe, PerformanceSeries>>>;
  channelMix: ChannelMixItem[];
  activities: ClientActivityRow[];
}
