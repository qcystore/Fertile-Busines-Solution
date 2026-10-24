import React, { useEffect } from 'react';
import { AllProductsPage as AllProductsComponent } from '../components/AllProductsPage';
import { useQuote } from '../context/QuoteContext';

export const AllProductsPage: React.FC = () => {
  const { setSelectedCategory } = useQuote();

  useEffect(() => {
    // Read category from URL params if present
    const params = new URLSearchParams(window.location.search);
    const categoryParam = params.get('category');
    if (categoryParam) {
      setSelectedCategory(categoryParam);
    }
  }, [setSelectedCategory]);

  return <AllProductsComponent />;
};

export default AllProductsPage;
