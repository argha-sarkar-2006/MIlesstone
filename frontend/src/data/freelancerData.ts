// Freelancer dashboard data — fully typed TypeScript module.

import type { Tone } from "./adminData";

export type ActionVariant = "primary" | "secondary";

export type DeliverableStatus = {
  label: string;
  tone: Tone;
};

export type Deliverable = {
  id: string;
  title: string;
  status: DeliverableStatus;
  projectLine: string;
  /** Quoted revision feedback, present when status is "Revision requested". */
  quote?: string;
  /** Free-form note, present on in-progress or in-review items. */
  note?: string;
  amount: string;
  dueText: string;
  actionLabel: string;
  actionVariant: ActionVariant;
};

export type AgreementStatus = {
  label: string;
  tone: Tone;
};

export type FundingStatus = {
  label: string;
  tone: Tone;
};

export type FreelancerProject = {
  name: string;
  client: string;
  agreement: AgreementStatus;
  completed: number;
  active: number;
  total: number;
  ratio: string;
  deadline: string;
  funding: FundingStatus;
};

export type MoneyItem = {
  label: string;
  sub: string;
  amount: string;
  dotColor: string;
};

export type AgreementSpec = {
  label: string;
  value: string;
};

export type FreelancerData = {
  header: {
    greeting: string;
    subtitle: string;
  };
  deliverables: Deliverable[];
  projects: FreelancerProject[];
  moneyOnItsWay: {
    pendingAmount: string;
    upsideText: string;
    items: MoneyItem[];
    approvedYear: string;
  };
  agreementToReview: {
    title: string;
    sub: string;
    specs: AgreementSpec[];
  };
};

export const FREELANCER_DATA: FreelancerData = {
  header: {
    greeting: "Morning, Marco",
    subtitle: "2 active projects · 9 assigned milestones · 7 projects completed",
  },
  deliverables: [
    {
      id: "del-m2",
      title: "M2 · Availability endpoints",
      status: { label: "Revision requested", tone: "red" },
      projectLine: "Fernwood Booking API · Fernwood & Co.",
      quote: '"Timezone handling returns UTC for AU locations — please localize."',
      amount: "$6,200",
      dueText: "Due Nov 29 · 6 days",
      actionLabel: "Respond",
      actionVariant: "secondary",
    },
    {
      id: "del-m4",
      title: "M4 · Payment flow QA",
      status: { label: "In progress", tone: "blue" },
      projectLine: "Helio Checkout Rebuild · Helio Commerce",
      note: "3 of 5 acceptance criteria ready",
      amount: "$16,800",
      dueText: "Due Dec 2 · 9 days",
      actionLabel: "Submit",
      actionVariant: "primary",
    },
    {
      id: "del-m3",
      title: "M3 · Cart & tax engine",
      status: { label: "In client review", tone: "amber" },
      projectLine: "Helio Checkout Rebuild · Helio Commerce",
      note: "Auto-approves Nov 26 if the client does not respond",
      amount: "$16,800",
      dueText: "Submitted Nov 21",
      actionLabel: "View",
      actionVariant: "secondary",
    },
  ],
  projects: [
    {
      name: "Helio Checkout Rebuild",
      client: "Helio Commerce",
      agreement: { label: "Active", tone: "green" },
      completed: 2,
      active: 1,
      total: 5,
      ratio: "2/5",
      deadline: "Dec 2",
      funding: { label: "Fully funded", tone: "green" },
    },
    {
      name: "Fernwood Booking API",
      client: "Fernwood & Co.",
      agreement: { label: "Active", tone: "green" },
      completed: 1,
      active: 1,
      total: 3,
      ratio: "1/3",
      deadline: "Nov 29",
      funding: { label: "Fully funded", tone: "green" },
    },
    {
      name: "Pulse Analytics SDK",
      client: "Pulse Health",
      agreement: { label: "Needs signature", tone: "amber" },
      completed: 0,
      active: 0,
      total: 3,
      ratio: "0/3",
      deadline: "Jan 20",
      funding: { label: "Not funded yet", tone: "neutral" },
    },
  ],
  moneyOnItsWay: {
    pendingAmount: "$9,600",
    upsideText: "+ $16,800 if M3 is approved",
    items: [
      {
        label: "Awaiting release",
        sub: "Approved · settlement signer authorizing",
        amount: "$4,800",
        dotColor: "#D97706",
      },
      {
        label: "Processing",
        sub: "Payment partner · expected Nov 25",
        amount: "$4,800",
        dotColor: "#1D5CE5",
      },
    ],
    approvedYear: "$96,400",
  },
  agreementToReview: {
    title: "Pulse Analytics SDK",
    sub: "Kestrel Digital · sent Nov 20",
    specs: [
      { label: "Total value", value: "$22,000" },
      { label: "Milestones", value: "3 · Dec 15 – Jan 20" },
      { label: "Revisions", value: "2 per milestone" },
    ],
  },
};
