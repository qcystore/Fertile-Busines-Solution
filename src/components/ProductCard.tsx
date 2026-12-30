import React, { useState } from 'react';
import { Product } from '../types';
import { useQuote } from '../context/QuoteContext';
import { Plus, Check, Shield, FileText, Info, Building2, ChevronRight, PackageCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { ProductImage, getPrimaryCachedImageUrl } from './ProductImage';
import { preloadImageUrl } from '../lib/imageCache';
import { orderOnWhatsAppUrl } from '../lib/orderWhatsApp';

interface ProductCardProps {
  product: Product;
  index?: number;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, index = 0 }) => {
  const { userMode, addToQuote, updateQuantity, removeFromQuote, quoteItems, openProductDetail } = useQuote();
  const [justAdded, setJustAdded] = useState(false);

  const existingQuoteItem = quoteItems.find(item => item.product.id === product.id);
  const qtyInCart = existingQuoteItem ? existingQuoteItem.quantity : 0;
  const minimumQty = userMode === 'wholesale' ? product.wholesaleMoq : 1;

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (justAdded) return;
    addToQuote(product, minimumQty);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1500);
  };

  const handleUpdateQty = (e: React.MouseEvent, newQty: number) => {
    e.stopPropagation();
    if (newQty < minimumQty) {
      removeFromQuote(product.id);
    } else {
      updateQuantity(product.id, newQty);
    }
  };

  const bestWholesaleTier = product.wholesaleTiers[product.wholesaleTiers.length - 1];

  const handleWarmImages = () => {
    if (product.image) preloadImageUrl(getPrimaryCachedImageUrl(product.image));
    if (product.galleryImages?.[0]) {
      preloadImageUrl(getPrimaryCachedImageUrl(product.galleryImages[0]));
    }
  };

  return (
    <motion.div 
      id={`product-card-${product.id}`}
      onClick={() => openProductDetail(product)}
      onMouseEnter={handleWarmImages}
      onTouchStart={handleWarmImages}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      className="group bg-white rounded-xl border border-slate-200/90 hover:border-amber-500/80 hover:shadow-lg transition-all duration-300 flex flex-col overflow-hidden cursor-pointer"
    >
      {/* Image & Badges Zone */}
      <div className="relative bg-slate-100 aspect-[4/3] overflow-hidden flex items-center justify-center">
        <ProductImage
          src={product.image}
          alt={product.name}
          category={product.category}
          brand={product.brand}
          priority={index < 2}
          className="w-full h-full object-contain"
          containerClassName="w-full h-full relative flex items-center justify-center bg-slate-100 overflow-hidden"
        />

        {/* SKU Pill Top Left */}
        <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 z-10">
          <span className="bg-slate-900/90 backdrop-blur-xs text-white text-[8px] sm:text-[10px] font-bold px-1.5 py-0.5 sm:px-2 sm:py-0.5 rounded tracking-wide uppercase shadow-xs">
            {product.sku}
          </span>
        </div>

        {/* Brand Name on the Lower Corner of Product Image */}
        <div className="absolute bottom-1.5 right-1.5 sm:bottom-2.5 sm:right-2.5 z-10 pointer-events-none">
          <span className="bg-slate-950/90 text-amber-400 border border-slate-700/80 backdrop-blur-xs text-[8px] sm:text-[10px] font-black px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded sm:rounded-md tracking-wider uppercase shadow-xs">
            {product.brand}
          </span>
        </div>

        {/* Mode-specific Badge */}
        {userMode === 'wholesale' && (
          <div className="absolute bottom-1.5 left-1.5 sm:bottom-2.5 sm:left-2.5 z-10 bg-amber-500 text-slate-950 text-[8px] sm:text-[10px] font-black px-1.5 py-0.5 rounded shadow-xs flex items-center gap-0.5 sm:gap-1">
            <Building2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            <span>MOQ: {product.wholesaleMoq}</span>
          </div>
        )}
      </div>

      {/* Product Information Body */}
      <div className="p-2 sm:p-3 md:p-3.5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug group-hover:text-amber-600 transition-colors line-clamp-2">
            {product.name}
          </h3>
        </div>

        {/* Pricing & RFQ Trigger Area */}
        <div className="mt-1.5 sm:mt-2.5 pt-1.5 sm:pt-2 border-t border-slate-100">
          
          {/* Price display differs by mode */}
          <div className="mb-1.5 sm:mb-2">
            {userMode === 'wholesale' ? (
              <div>
                <div className="flex items-baseline justify-between gap-1 flex-wrap">
                  <div className="text-[10px] sm:text-xs text-slate-500 font-medium">Wholesale:</div>
                  <span className="text-[9px] sm:text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 sm:px-1.5 sm:py-0.5 rounded">
                    Save up to {bestWholesaleTier.discountPct}%
                  </span>
                </div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-sm sm:text-lg font-extrabold text-slate-900">
                    ₵{product.wholesalePrice.toFixed(2)}
                  </span>
                  <span className="text-[10px] sm:text-xs text-slate-500">/ unit</span>
                </div>
                <div className="text-[9px] sm:text-[10px] text-amber-700 font-medium mt-0.5 truncate">
                  As low as ₵{bestWholesaleTier.pricePerUnit.toFixed(2)} ({bestWholesaleTier.minQty}+)
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-sm sm:text-lg font-extrabold text-slate-900">
                    ₵{product.retailPrice.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Explicit "Add to Quote" Action Zone */}
          <motion.div layout className="flex items-center gap-1.5 sm:gap-2" onClick={(e) => e.stopPropagation()}>
            {qtyInCart > 0 ? (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex flex-1 items-center justify-between border border-slate-300 rounded-lg bg-slate-50 overflow-hidden"
              >
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={(e) => handleUpdateQty(e, qtyInCart - 1)}
                  className="px-2 sm:px-3 py-1 text-xs text-slate-700 hover:bg-slate-200 font-bold transition-colors"
                >
                  -
                </motion.button>
                <motion.div key={qtyInCart} initial={{ scale: 1.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-xs font-bold text-slate-900 px-1 sm:px-2">
                  {qtyInCart}
                </motion.div>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={(e) => handleUpdateQty(e, qtyInCart + 1)}
                  className="px-2 sm:px-3 py-1 text-xs text-slate-700 hover:bg-slate-200 font-bold transition-colors"
                >
                  +
                </motion.button>
              </motion.div>
            ) : (
              <motion.button
                whileTap={{ scale: 0.95 }}
                id={`add-to-quote-btn-${product.id}`}
                type="button"
                onClick={handleAdd}
                disabled={justAdded}
                aria-busy={justAdded}
                className={`flex-1 py-1.5 px-2 sm:px-2.5 disabled:cursor-default rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all shadow-2xs ${
                  justAdded
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white'
                }`}
              >
                {justAdded ? (
                  <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="flex items-center gap-1">
                    <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                    <span className="whitespace-nowrap">Added</span>
                  </motion.div>
                ) : (
                  <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="flex items-center gap-1">
                    <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                    <span className="whitespace-nowrap">Add to Cart</span>
                  </motion.div>
                )}
              </motion.button>
            )}
          </motion.div>

          <a
            href={orderOnWhatsAppUrl(product)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="mt-1.5 w-full block text-center text-[10px] sm:text-xs font-bold text-emerald-700 hover:underline"
          >
            Order on WhatsApp
          </a>

        </div>
      </div>
    </motion.div>
  );
};
