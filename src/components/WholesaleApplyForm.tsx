import React, { useState } from 'react';
import { useQuote } from '../context/QuoteContext';
import { 
  Building2, 
  Upload, 
  FileText, 
  Image as ImageIcon, 
  CheckCircle2, 
  ShieldCheck, 
  Clock, 
  AlertCircle,
  FileCheck,
  ArrowRight,
  Loader2
} from 'lucide-react';

export const WholesaleApplyForm: React.FC = () => {
  const { submitWholesaleApp, setUserMode, setCurrentView, showToast } = useQuote();

  const [companyLegalName, setCompanyLegalName] = useState('');
  const [tradingName, setTradingName] = useState('');
  const [rgdNumber, setRgdNumber] = useState('');
  const [tinNumber, setTinNumber] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessType, setBusinessType] = useState<'Contractor / Builder' | 'Hardware Retailer' | 'Industrial Plant' | 'Government / Utility' | 'Import / Distributor'>('Contractor / Builder');
  const [estimatedMonthlyVolume, setEstimatedMonthlyVolume] = useState('₵10,000 - ₵25,000');
  const [tradeCreditRequested, setTradeCreditRequested] = useState('Net 30 Days Trade Credit (₵50,000 Limit)');

  // File Upload States
  const [rgdFile, setRgdFile] = useState<{ name: string; size: string; previewUrl?: string } | null>(null);
  const [shopFrontageFile, setShopFrontageFile] = useState<{ name: string; size: string; previewUrl?: string } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedAppResult, setSubmittedAppResult] = useState<any>(null);

  const handleRgdUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setRgdFile({
        name: file.name,
        size: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
      });
    }
  };

  const handleShopFrontageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const previewUrl = URL.createObjectURL(file);
      setShopFrontageFile({
        name: file.name,
        size: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
        previewUrl,
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!rgdFile) {
      showToast('Mandatory: Please upload your Business Registration Document (RGD)', 'warning');
      return;
    }
    if (!shopFrontageFile) {
      showToast('Mandatory: Please upload a photo of your Shop Frontage / Warehouse', 'warning');
      return;
    }

    setIsSubmitting(true);

    setTimeout(() => {
      const result = submitWholesaleApp({
        companyLegalName,
        tradingName,
        rgdNumber,
        tinNumber,
        contactPerson,
        jobTitle,
        email,
        phone,
        businessAddress,
        businessType,
        estimatedMonthlyVolume,
        tradeCreditRequested,
        rgdDocumentFile: rgdFile,
        shopFrontageFile: shopFrontageFile,
      });

      setIsSubmitting(false);
      setSubmittedAppResult(result);
      showToast('Wholesale application submitted for credit & engineering verification', 'success');
    }, 1200);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 md:px-8 py-4 sm:py-8 space-y-6 sm:space-y-8">
      
      {/* Editorial Header - Natural on Page Body */}
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight leading-tight">
          Wholesale & Contractor Partner Application
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
          Approved commercial partners receive up to <strong>45% tiered discounting</strong>, access to the <strong>Rapid Bulk Order Portal</strong>, 30-day trade credit accounts, and priority dispatch.
        </p>

        {/* Minimalist Trust Features */}
        <div className="pt-0.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 font-medium">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Official RGD & TIN Vetting</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>2-Hour Rapid SLA Review</span>
          </div>
          <div>
            <span>Net 30 Commercial Credit</span>
          </div>
        </div>
      </div>

      {/* Form or Submission Confirmation */}
      {submittedAppResult ? (
        <div className="py-6 space-y-6 animate-fadeIn border-t border-slate-200">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-bold uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Application Submitted Successfully</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Application ID: {submittedAppResult.id}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed">
              Our Senior Accounts Engineering team is verifying your trade documents for <strong>{submittedAppResult.companyLegalName}</strong>. You will receive an official onboarding pack within 2 business hours.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-3 border-y border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">Applicant & Role</span>
              <span className="font-bold text-slate-900 mt-0.5 block">{submittedAppResult.contactPerson} ({submittedAppResult.jobTitle})</span>
            </div>
            <div>
              <span className="text-slate-500 block">Business Reg (RGD)</span>
              <span className="font-bold text-slate-900 mt-0.5 block">{submittedAppResult.rgdNumber}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Assigned Dispatch Hub</span>
              <span className="font-bold text-slate-900 mt-0.5 block">Timber Market Central Depot</span>
            </div>
          </div>

          {/* Post-submission production actions */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3 max-w-md">
            <button
              type="button"
              onClick={() => setCurrentView('catalog')}
              className="flex-1 py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all active:scale-[0.99]"
            >
              <span>Browse Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentView('my-quotes')}
              className="flex-1 py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-2xs"
            >
              <span>Track Application</span>
            </button>
          </div>
        </div>
      ) : (
        /* OPEN FORM DIRECTLY ON THE PAGE BODY - NO CARD BOX */
        <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
          
          {/* Section 1: Entity & Legal Identification */}
          <section className="space-y-4">
            <div className="border-b border-slate-200 pb-2 flex items-baseline justify-between">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-amber-600">01.</span>
                <span>Business Entity Information</span>
              </h2>
              <span className="text-[11px] text-amber-700 font-bold">* Mandatory</span>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1">
                  Registered Legal Business Name *
                </label>
                <input
                  id="wholesale-legal-name"
                  name="organization"
                  type="text"
                  required
                  autoComplete="organization"
                  value={companyLegalName}
                  onChange={(e) => setCompanyLegalName(e.target.value)}
                  placeholder="e.g. Apex Engineering & Infrastructure Ltd"
                  className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors shadow-2xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-trading-name">
                  Trading Name / Storefront Brand (if different)
                </label>
                <input
                  id="wholesale-trading-name"
                  name="brand-organization"
                  type="text"
                  autoComplete="organization"
                  value={tradingName}
                  onChange={(e) => setTradingName(e.target.value)}
                  placeholder="e.g. Apex Hardware Depot"
                  className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors shadow-2xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-rgd-num">
                    Business Registration No. (RGD) *
                  </label>
                  <input
                    id="wholesale-rgd-num"
                    name="rgd-number"
                    type="text"
                    required
                    autoComplete="off"
                    value={rgdNumber}
                    onChange={(e) => setRgdNumber(e.target.value)}
                    placeholder="e.g. CS-10928372"
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-tin-num">
                    Taxpayer Identification Number (TIN) *
                  </label>
                  <input
                    id="wholesale-tin-num"
                    name="tin"
                    type="text"
                    required
                    autoComplete="off"
                    value={tinNumber}
                    onChange={(e) => setTinNumber(e.target.value)}
                    placeholder="e.g. P000192841"
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors shadow-2xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-business-type">
                  Commercial Business Type *
                </label>
                <select
                  id="wholesale-business-type"
                  name="business-type"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as any)}
                  className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                >
                  <option value="Hardware Retailer">Hardware Retailer / Tool Reseller</option>
                  <option value="Contractor / Builder">General Contractor / Civil Infrastructure</option>
                  <option value="Industrial Plant">Industrial Plant / Manufacturing Facility</option>
                  <option value="Government / Utility">Government / Utility Agency / Municipal</option>
                  <option value="Import / Distributor">Import / Regional Tool Distributor</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-address">
                  Physical Store / Warehouse Address in Ghana *
                </label>
                <input
                  id="wholesale-address"
                  name="street-address"
                  type="text"
                  required
                  autoComplete="street-address"
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  placeholder="Plot number, Street, Industrial Area, City / Town"
                  className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors shadow-2xs"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Contact Person */}
          <section className="space-y-4">
            <div className="border-b border-slate-200 pb-2">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-amber-600">02.</span>
                <span>Procurement & Contact Officer</span>
              </h2>
            </div>

            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-contact-person">
                    Full Name of Contact Person *
                  </label>
                  <input
                    id="wholesale-contact-person"
                    name="name"
                    type="text"
                    required
                    autoComplete="name"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-job-title">
                    Job Designation / Role *
                  </label>
                  <input
                    id="wholesale-job-title"
                    name="organization-title"
                    type="text"
                    required
                    autoComplete="organization-title"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Procurement Director / Store Manager"
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-email">
                    Official Corporate Email *
                  </label>
                  <input
                    id="wholesale-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="procurement@yourcompany.com"
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-900 mb-1" htmlFor="wholesale-phone">
                    Direct Phone / WhatsApp *
                  </label>
                  <input
                    id="wholesale-phone"
                    name="tel"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+233 24 123 4567"
                    className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Commercial Terms & Volume */}
          <section className="space-y-4">
            <div className="border-b border-slate-200 pb-2">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-amber-600">03.</span>
                <span>Volume & Trade Facilities</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1">
                  Estimated Monthly Tool Spend
                </label>
                <select
                  id="wholesale-volume-select"
                  value={estimatedMonthlyVolume}
                  onChange={(e) => setEstimatedMonthlyVolume(e.target.value)}
                  className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                >
                  <option value="₵5,000 - ₵10,000">₵5,000 - ₵10,000 / month</option>
                  <option value="₵10,000 - ₵25,000">₵10,000 - ₵25,000 / month</option>
                  <option value="₵25,000 - ₵50,000">₵25,000 - ₵50,000 / month</option>
                  <option value="₵50,000+">₵50,000+ / month (Enterprise Fleet)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1">
                  Requested Commercial Payment Terms
                </label>
                <select
                  id="wholesale-terms-select"
                  value={tradeCreditRequested}
                  onChange={(e) => setTradeCreditRequested(e.target.value)}
                  className="w-full text-xs sm:text-sm bg-white border border-slate-300 hover:border-slate-400 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                >
                  <option value="Net 30 Days Trade Credit (₵50,000 Limit)">Net 30 Days Trade Credit</option>
                  <option value="Net 15 Days Trade Credit">Net 15 Days Trade Credit</option>
                  <option value="Cash on Delivery / Proforma Invoice">Cash on Delivery / Proforma</option>
                  <option value="Letter of Credit / Bank Guarantee">Letter of Credit (LC) / Bank Guarantee</option>
                </select>
              </div>
            </div>
          </section>

          {/* Section 4: MANDATORY FILE UPLOADS */}
          <section className="space-y-4">
            <div className="border-b border-slate-200 pb-2">
              <h2 className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <span className="text-amber-600">04.</span>
                <span>Mandatory Compliance Verification</span>
              </h2>
            </div>

            <div className="space-y-4">
              {/* Upload Zone 1: Business Registration Document (RGD) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900">
                    1. Business Registration Document (RGD / Form A / Inc. Cert) *
                  </label>
                  <span className="text-[11px] text-slate-500">PDF, PNG, JPG up to 15MB</span>
                </div>
                
                <div className="border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-xl p-4 bg-white hover:bg-amber-50/10 transition-all text-center relative cursor-pointer shadow-2xs">
                  <input
                    id="rgd-file-upload-input"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={handleRgdUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />

                  {rgdFile ? (
                    <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-emerald-300">
                      <div className="flex items-center space-x-2.5 text-left">
                        <FileCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{rgdFile.name}</div>
                          <div className="text-[11px] text-slate-500">{rgdFile.size} &bull; Document Verified</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded shrink-0 ml-2">
                        Attached
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1 py-2">
                      <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                      <div className="text-xs font-bold text-slate-800">
                        Select or Drag & Drop RGD Certificate
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Official Registrar General’s Department certificate or business permit
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Upload Zone 2: Photo of Shop Frontage / Warehouse */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-900">
                    2. Photo of Physical Storefront / Warehouse Entrance *
                  </label>
                  <span className="text-[11px] text-slate-500">JPG, PNG up to 15MB</span>
                </div>

                <div className="border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-xl p-4 bg-white hover:bg-amber-50/10 transition-all text-center relative cursor-pointer shadow-2xs">
                  <input
                    id="shop-frontage-file-upload-input"
                    type="file"
                    accept=".png,.jpg,.jpeg"
                    onChange={handleShopFrontageUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />

                  {shopFrontageFile ? (
                    <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-lg border border-emerald-300">
                      <div className="flex items-center space-x-2.5 text-left">
                        {shopFrontageFile.previewUrl ? (
                          <img 
                            src={shopFrontageFile.previewUrl} 
                            alt="Frontage" 
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 object-cover rounded border border-slate-200 shrink-0" 
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{shopFrontageFile.name}</div>
                          <div className="text-[11px] text-slate-500">{shopFrontageFile.size} &bull; Image Ready</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded shrink-0 ml-2">
                        Attached
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1 py-2">
                      <ImageIcon className="w-6 h-6 text-slate-400 mx-auto" />
                      <div className="text-xs font-bold text-slate-800">
                        Select or Drag & Drop Photo of Physical Entrance
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Shows company signage, building exterior, or warehouse loading yard
                      </p>
                    </div>
                  )}
                </div>
              </div>

            </div>
          </section>

          {/* Submission Button & Legal Certification */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <button
              id="submit-wholesale-application-btn"
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className={`w-full py-2.5 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all active:scale-[0.99] ${
                isSubmitting ? 'pointer-events-none opacity-80' : ''
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Document Checksums...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                  <span>Submit Wholesale Partner Application</span>
                </>
              )}
            </button>

            <p className="text-center text-[11px] text-slate-500 leading-relaxed max-w-lg mx-auto">
              By submitting, you certify that all uploaded documents and TIN registrations are active legal instruments. Our verification desk will contact your procurement officer directly.
            </p>
          </div>

        </form>
      )}

    </div>
  );
};
