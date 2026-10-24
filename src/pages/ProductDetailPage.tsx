import React, { useEffect } from 'react';
import { ProductPage as ProductPageComponent } from '../components/ProductPage';
import { useQuote } from '../context/QuoteContext';

interface ProductDetailPageProps {
  productId?: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ productId }) => {
  const { selectedProduct, openProductDetail, products } = useQuote();

  useEffect(() => {
    // If productId prop or URL pathname has an ID and it's not currently selected, look it up
    let targetId = productId;
    if (!targetId) {
      const pathParts = window.location.pathname.split('/');
      const prodIndex = pathParts.indexOf('product');
      if (prodIndex !== -1 && pathParts[prodIndex + 1]) {
        targetId = decodeURIComponent(pathParts[prodIndex + 1]);
      }
    }

    if (targetId && (!selectedProduct || selectedProduct.id !== targetId)) {
      const found = products.find(
        p => p.id === targetId || p.sku.toLowerCase() === targetId.toLowerCase()
      );
      if (found) {
        openProductDetail(found);
      }
    }
  }, [productId, selectedProduct, openProductDetail, products]);

  return <ProductPageComponent />;
};

export default ProductDetailPage;
