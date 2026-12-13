export type UserMode = 'retail' | 'wholesale';

export type StockStatus = 'in-stock' | 'low-stock' | 'lead-time-required';

export interface WholesaleTier {
  minQty: number;
  pricePerUnit: number;
  discountPct: number;
}

export interface TechnicalSpec {
  label: string;
  value: string;
}

export interface ProductCategoryAssignment {
  category: string;
  subcategory?: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  additionalCategories?: ProductCategoryAssignment[];
  retailPrice: number;
  wholesalePrice: number; // base wholesale price
  wholesaleTiers: WholesaleTier[];
  wholesaleMoq: number;
  inventoryCount: number;
  stockStatus: StockStatus;
  depotLocation: string;
  image: string;
  galleryImages: string[];
  shortDescription: string;
  fullDescription: string;
  keyFeatures: string[];
  specs: TechnicalSpec[];
  certifications: string[];
  warranty: string;
  leadTimeDays: number;
  weightKg: number;
  isPopular?: boolean;
}

export interface QuoteItem {
  product: Product;
  quantity: number;
  targetPriceNote?: string;
  unitPrice: number;
}

export type QuoteStatus =
  | 'pending_review'
  | 'confirmed'
  | 'engineer_assigned'
  | 'quote_ready'
  | 'paid'
  | 'processing'
  | 'approved'
  | 'dispatched'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'refunded';

export interface QuoteRequest {
  id: string;
  userId?: string;
  referenceNumber: string;
  createdAt: string;
  updatedAt?: string;
  userMode: UserMode;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  taxId?: string;
  projectRef?: string;
  jobsiteAddress: string;
  city: string;
  targetDeliveryDate: string;
  paymentTermsRequested: string;
  items: QuoteItem[];
  specialInstructions?: string;
  status: QuoteStatus;
  paymentStatus?: PaymentStatus;
  amountPaid?: number;
  assignedEngineer?: string;
  estimatedTotal: number;
  formalQuotationUrl?: string;
  confirmedAt?: string;
  paidAt?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  adminNote?: string;
  trackToken?: string;
}

export interface WholesaleApplication {
  id: string;
  companyLegalName: string;
  tradingName: string;
  rgdNumber: string; // Business Registration Document number
  tinNumber: string; // Tax ID
  contactPerson: string;
  jobTitle: string;
  email: string;
  phone: string;
  businessAddress: string;
  businessType: 'Contractor / Builder' | 'Hardware Retailer' | 'Industrial Plant' | 'Government / Utility' | 'Import / Distributor';
  estimatedMonthlyVolume: string;
  tradeCreditRequested: string;
  rgdDocumentFile?: {
    name: string;
    size: string;
    url?: string;
  };
  shopFrontageFile?: {
    name: string;
    size: string;
    url?: string;
  };
  status: 'submitted' | 'under_review' | 'approved';
  submittedAt: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'contractor' | 'retail' | 'procurement_manager' | 'admin';
  isAdmin?: boolean;
  companyName?: string;
  tinNumber?: string;
  isWholesaleVerified?: boolean;
  avatar?: string;
}
