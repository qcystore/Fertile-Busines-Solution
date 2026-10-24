import React from 'react';
import { BulkOrderPortal } from '../components/BulkOrderPortal';
import { WholesaleApplyForm } from '../components/WholesaleApplyForm';
import { useQuote } from '../context/QuoteContext';

export const BulkPortalPage: React.FC = () => {
  const { currentUser, userMode } = useQuote();
  const isWholesaleBuyer = currentUser?.role === 'contractor' || userMode === 'wholesale';

  if (!isWholesaleBuyer) {
    return <WholesaleApplyForm />;
  }

  return <BulkOrderPortal />;
};

export default BulkPortalPage;
