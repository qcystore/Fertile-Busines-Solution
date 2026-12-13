import { PaymentStatus, QuoteStatus } from '../types';

export interface OrderStatusMeta {
  value: QuoteStatus;
  label: string;
  shortLabel: string;
  customerDescription: string;
  badgeClass: string;
  stepIndex: number;
}

export const ORDER_STATUS_LIST: OrderStatusMeta[] = [
  {
    value: 'pending_review',
    label: 'Pending Confirmation',
    shortLabel: 'Pending',
    customerDescription: 'Order received and awaiting confirmation from our desk.',
    badgeClass: 'bg-amber-50 text-amber-900 border border-amber-200',
    stepIndex: 0,
  },
  {
    value: 'engineer_assigned',
    label: 'Under Review',
    shortLabel: 'In Review',
    customerDescription: 'Assigned to our sales engineering team for verification.',
    badgeClass: 'bg-slate-100 text-slate-800 border border-slate-200',
    stepIndex: 0,
  },
  {
    value: 'quote_ready',
    label: 'Quote Ready',
    shortLabel: 'Quote Ready',
    customerDescription: 'Official pricing and pro-forma quote prepared.',
    badgeClass: 'bg-sky-50 text-sky-900 border border-sky-200',
    stepIndex: 0,
  },
  {
    value: 'confirmed',
    label: 'Order Confirmed',
    shortLabel: 'Confirmed',
    customerDescription: 'Your order has been confirmed and scheduled.',
    badgeClass: 'bg-blue-50 text-blue-900 border border-blue-200',
    stepIndex: 1,
  },
  {
    value: 'approved',
    label: 'Confirmed & Approved',
    shortLabel: 'Approved',
    customerDescription: 'Order approved and scheduled for fulfillment.',
    badgeClass: 'bg-blue-50 text-blue-900 border border-blue-200',
    stepIndex: 1,
  },
  {
    value: 'paid',
    label: 'Paid',
    shortLabel: 'Paid',
    customerDescription: 'Payment received and verified.',
    badgeClass: 'bg-emerald-50 text-emerald-900 border border-emerald-200',
    stepIndex: 2,
  },
  {
    value: 'processing',
    label: 'Preparing / Packing',
    shortLabel: 'Processing',
    customerDescription: 'Equipment is being packed at our Accra depot.',
    badgeClass: 'bg-indigo-50 text-indigo-900 border border-indigo-200',
    stepIndex: 2,
  },
  {
    value: 'dispatched',
    label: 'Dispatched',
    shortLabel: 'Dispatched',
    customerDescription: 'Out for delivery / ready for dispatch.',
    badgeClass: 'bg-amber-100 text-amber-950 border border-amber-300',
    stepIndex: 3,
  },
  {
    value: 'delivered',
    label: 'Delivered',
    shortLabel: 'Delivered',
    customerDescription: 'Order delivered and completed.',
    badgeClass: 'bg-emerald-100 text-emerald-950 border border-emerald-300',
    stepIndex: 4,
  },
  {
    value: 'cancelled',
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    customerDescription: 'This order was cancelled.',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
    stepIndex: -1,
  },
];

export const ORDER_STATUS_MAP: Record<QuoteStatus, OrderStatusMeta> = ORDER_STATUS_LIST.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<QuoteStatus, OrderStatusMeta>
);

export function getOrderStatusMeta(status?: string): OrderStatusMeta {
  const key = (status || 'pending_review') as QuoteStatus;
  return ORDER_STATUS_MAP[key] || ORDER_STATUS_MAP.pending_review;
}

export const PAYMENT_STATUS_LIST: { value: PaymentStatus; label: string; className: string }[] = [
  { value: 'unpaid', label: 'Unpaid', className: 'bg-slate-100 text-slate-700 border border-slate-200' },
  { value: 'partial', label: 'Partial Paid', className: 'bg-amber-50 text-amber-800 border border-amber-200' },
  { value: 'paid', label: 'Paid', className: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
  { value: 'refunded', label: 'Refunded', className: 'bg-rose-50 text-rose-800 border border-rose-200' },
];

export function getPaymentStatusMeta(paymentStatus?: string) {
  return (
    PAYMENT_STATUS_LIST.find((p) => p.value === paymentStatus) || PAYMENT_STATUS_LIST[0]
  );
}
