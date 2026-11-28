// Admin dashboard data — fully typed TypeScript module.

export type Tone = "green" | "blue" | "amber" | "red" | "neutral";
export type ActiveTone = "active" | "danger";
export type TransactionType = "release" | "funding" | "pending" | "failed" | "refund";
export type IconType = "clock" | "alert" | "card" | "check" | "fileText";

export type KpiItem = {
  label: string;
  value: string;
  delta?: string;
};

export type EscrowSegment = {
  percent: number;
  color: string;
};

export type EscrowBreakdownItem = {
  label: string;
  amount: string;
  color: string;
};

export type ChartDataPoint = {
  month: string;
  funded: number;
  released: number;
};

export type StatusPill = {
  label: string;
  tone: Tone;
};

export type ActiveProject = {
  name: string;
  client: string;
  completed: number;
  active: number;
  total: number;
  activeTone?: ActiveTone;
  ratio: string;
  funded: string;
  totalValue: string;
  nextDue: string;
  status: StatusPill;
};

export type RecentTransaction = {
  type: TransactionType;
  iconTone: Tone;
  title: string;
  sub: string;
  status: StatusPill;
  amount: string;
  date: string;
};

export type NeedsAttentionItem = {
  tone: Tone;
  icon: IconType;
  title: string;
  sub: string;
  amount: string;
};

export type UpcomingDeadline = {
  day: string;
  num: string;
  mon: string;
  title: string;
  project: string;
  amount: string;
  status: string;
  statusTone: Tone;
};

export type ProjectActivityItem = {
  initials: string;
  tone: Tone;
  actor: string;
  action: string;
  target: string;
  meta: string;
};

export type AdminData = {
  header: {
    greeting: string;
    subtitlePrefix: string;
    updatedText: string;
  };
  kpisByRange: Record<"30d" | "90d" | "YTD", KpiItem[]>;
  escrow: {
    totalHeld: string;
    fundedAgreementsNote: string;
    unfundedNote: string;
    segments: EscrowSegment[];
    breakdown: EscrowBreakdownItem[];
    chartByRange: Record<"30d" | "90d" | "YTD", ChartDataPoint[]>;
    policyNote: string;
  };
  activeProjects: ActiveProject[];
  recentTransactions: RecentTransaction[];
  needsAttention: NeedsAttentionItem[];
  upcomingDeadlines: UpcomingDeadline[];
  projectActivity: ProjectActivityItem[];
};

export const ADMIN_DATA: AdminData = {
  header: {
    greeting: "Good morning, Priya",
    subtitlePrefix: "Northstar Studio",
    updatedText: "Updated 2 min ago",
  },
  kpisByRange: {
    "30d": [
      { label: "Active projects", value: "24", delta: "+3" },
      { label: "Clients", value: "17", delta: "+2" },
      { label: "Freelancers", value: "41", delta: "+5" },
      { label: "Agreement value", value: "$1.28M", delta: "+12%" },
      { label: "Pending approvals", value: "7" },
      { label: "Active disputes", value: "2" },
    ],
    "90d": [
      { label: "Active projects", value: "29", delta: "+7" },
      { label: "Clients", value: "21", delta: "+4" },
      { label: "Freelancers", value: "48", delta: "+9" },
      { label: "Agreement value", value: "$3.42M", delta: "+18%" },
      { label: "Pending approvals", value: "7" },
      { label: "Active disputes", value: "3" },
    ],
    YTD: [
      { label: "Active projects", value: "38", delta: "+14" },
      { label: "Clients", value: "26", delta: "+9" },
      { label: "Freelancers", value: "62", delta: "+19" },
      { label: "Agreement value", value: "$6.84M", delta: "+27%" },
      { label: "Pending approvals", value: "7" },
      { label: "Active disputes", value: "2" },
    ],
  },
  escrow: {
    totalHeld: "$412,380",
    fundedAgreementsNote: "Across 19 funded agreements",
    unfundedNote: "Committed but not yet funded · $186,000",
    segments: [
      { percent: 87.7, color: "#0F9D6E" },
      { percent: 5.9, color: "#1D5CE5" },
      { percent: 4.1, color: "#0D9488" },
      { percent: 2.3, color: "#DC2626" },
    ],
    breakdown: [
      { label: "Held for upcoming milestones", amount: "$361,880", color: "#0F9D6E" },
      { label: "Submitted, awaiting client approval", amount: "$24,100", color: "#1D5CE5" },
      { label: "Approved, awaiting settlement signer", amount: "$16,800", color: "#0D9488" },
      { label: "Frozen in dispute", amount: "$9,600", color: "#DC2626" },
    ],
    chartByRange: {
      "30d": [
        { month: "Jun", funded: 68, released: 48 },
        { month: "Jul", funded: 86, released: 66 },
        { month: "Aug", funded: 98, released: 52 },
        { month: "Sep", funded: 80, released: 78 },
        { month: "Oct", funded: 95, released: 72 },
        { month: "Nov", funded: 90, released: 60 },
      ],
      "90d": [
        { month: "Jun", funded: 62, released: 44 },
        { month: "Jul", funded: 82, released: 60 },
        { month: "Aug", funded: 92, released: 56 },
        { month: "Sep", funded: 84, released: 72 },
        { month: "Oct", funded: 96, released: 79 },
        { month: "Nov", funded: 94, released: 68 },
      ],
      YTD: [
        { month: "Jun", funded: 74, released: 52 },
        { month: "Jul", funded: 88, released: 70 },
        { month: "Aug", funded: 94, released: 64 },
        { month: "Sep", funded: 78, released: 75 },
        { month: "Oct", funded: 92, released: 81 },
        { month: "Nov", funded: 98, released: 73 },
      ],
    },
    policyNote:
      "Releases are authorized by the client's approval and the independent settlement signer. Admins can track, not release.",
  },
  activeProjects: [
    {
      name: "Helio Checkout Rebuild",
      client: "Helio Commerce",
      completed: 2,
      active: 1,
      total: 5,
      activeTone: "active",
      ratio: "3/5",
      funded: "$84.0k",
      totalValue: "$84.0k",
      nextDue: "Dec 2",
      status: { label: "Awaiting approval", tone: "amber" },
    },
    {
      name: "Atlas Brand System",
      client: "Atlas Freight",
      completed: 4,
      active: 0,
      total: 6,
      ratio: "4/6",
      funded: "$36.5k",
      totalValue: "$36.5k",
      nextDue: "Nov 28",
      status: { label: "On track", tone: "green" },
    },
    {
      name: "Meridian Data Platform",
      client: "Meridian Health",
      completed: 1,
      active: 1,
      total: 6,
      activeTone: "active",
      ratio: "2/6",
      funded: "$114.0k",
      totalValue: "$152.0k",
      nextDue: "Dec 9",
      status: { label: "Partially funded", tone: "blue" },
    },
    {
      name: "Corvid Mobile App v2",
      client: "Corvid Labs",
      completed: 1,
      active: 1,
      total: 5,
      activeTone: "danger",
      ratio: "2/5",
      funded: "$48.0k",
      totalValue: "$48.0k",
      nextDue: "Nov 26",
      status: { label: "In dispute", tone: "red" },
    },
    {
      name: "Fernwood Marketing Site",
      client: "Fernwood & Co.",
      completed: 4,
      active: 0,
      total: 5,
      ratio: "4/5",
      funded: "$18.2k",
      totalValue: "$18.2k",
      nextDue: "Dec 5",
      status: { label: "On track", tone: "green" },
    },
  ],
  recentTransactions: [
    {
      type: "release",
      iconTone: "green",
      title: "Release · M4 · Type & color tokens",
      sub: "Atlas Brand System · Sofia Lindqvist",
      status: { label: "Settled", tone: "green" },
      amount: "-$7,300",
      date: "Nov 23",
    },
    {
      type: "funding",
      iconTone: "blue",
      title: "Funding · M3–M4",
      sub: "Meridian Data Platform · Meridian Health",
      status: { label: "Confirmed", tone: "green" },
      amount: "+$38,000",
      date: "Nov 22",
    },
    {
      type: "pending",
      iconTone: "amber",
      title: "Pending release · M3 · Cart & tax engine",
      sub: "Helio Checkout Rebuild · Marco Bellini",
      status: { label: "Awaiting signer", tone: "amber" },
      amount: "$16,800",
      date: "Nov 22",
    },
    {
      type: "failed",
      iconTone: "red",
      title: "Failed · M1–M4",
      sub: "Quanta Analytics Dashboard · Quanta Capital",
      status: { label: "Card declined", tone: "red" },
      amount: "+$62,000",
      date: "Nov 21",
    },
    {
      type: "refund",
      iconTone: "neutral",
      title: "Refund · M2 · Auth rework (partial)",
      sub: "Corvid Mobile App v2 · Corvid Labs",
      status: { label: "Settled", tone: "green" },
      amount: "$2,400",
      date: "Nov 20",
    },
  ],
  needsAttention: [
    {
      tone: "blue",
      icon: "clock",
      title: "M3 · Cart & tax engine submitted",
      sub: "Helio Checkout · waiting on client 2d",
      amount: "$16,800",
    },
    {
      tone: "red",
      icon: "alert",
      title: "Dispute DSP-118 · evidence due in 31h",
      sub: "Corvid Mobile v2 · arbiter assigned",
      amount: "$9,600",
    },
    {
      tone: "red",
      icon: "card",
      title: "Funding failed — card declined",
      sub: "Quanta Analytics · AGR-2150",
      amount: "$62,000",
    },
    {
      tone: "amber",
      icon: "check",
      title: "M5 · Icon set awaiting review",
      sub: "Atlas Brand System · submitted today",
      amount: "$7,300",
    },
    {
      tone: "neutral",
      icon: "fileText",
      title: "AGR-2211 awaiting freelancer signature",
      sub: "Orbit CRM Migration · sent 3d ago",
      amount: "$27,500",
    },
  ],
  upcomingDeadlines: [
    {
      day: "Wed",
      num: "26",
      mon: "Nov",
      title: "Offline sync",
      project: "Corvid Mobile App v2",
      amount: "$9,600",
      status: "In dispute",
      statusTone: "red",
    },
    {
      day: "Fri",
      num: "28",
      mon: "Nov",
      title: "Iconography set",
      project: "Atlas Brand System",
      amount: "$7,300",
      status: "Submitted",
      statusTone: "blue",
    },
    {
      day: "Tue",
      num: "2",
      mon: "Dec",
      title: "Payment flow QA",
      project: "Helio Checkout Rebuild",
      amount: "$16,800",
      status: "3 of 5 criteria",
      statusTone: "amber",
    },
    {
      day: "Fri",
      num: "5",
      mon: "Dec",
      title: "Launch & handoff",
      project: "Fernwood Marketing Site",
      amount: "$3,640",
      status: "On track",
      statusTone: "green",
    },
    {
      day: "Tue",
      num: "9",
      mon: "Dec",
      title: "Ingestion pipeline",
      project: "Meridian Data Platform",
      amount: "$38,000",
      status: "Not yet funded",
      statusTone: "amber",
    },
  ],
  projectActivity: [
    {
      initials: "SL",
      tone: "neutral",
      actor: "Sofia Lindqvist",
      action: "submitted",
      target: "M5 · Icon set",
      meta: "Atlas Brand System · 12m ago",
    },
    {
      initials: "PP",
      tone: "green",
      actor: "Payment partner",
      action: "settled release for",
      target: "M4 · Type & color tokens",
      meta: "Atlas Brand System · 2h ago",
    },
    {
      initials: "MH",
      tone: "blue",
      actor: "Meridian Health",
      action: "funded $38,000 for",
      target: "M3–M4",
      meta: "Meridian Data Platform · 18h ago",
    },
    {
      initials: "AK",
      tone: "amber",
      actor: "Arbiter K. Osei",
      action: "requested evidence on",
      target: "DSP-118",
      meta: "Corvid Mobile App v2 · 1d ago",
    },
    {
      initials: "PR",
      tone: "neutral",
      actor: "Priya Raman",
      action: "sent agreement",
      target: "AGR-2211",
      meta: "Orbit CRM Migration · 3d ago",
    },
    {
      initials: "HC",
      tone: "blue",
      actor: "Helio Commerce",
      action: "approved",
      target: "M2 · Checkout UI",
      meta: "Helio Checkout Rebuild · 4d ago",
    },
  ],
};
