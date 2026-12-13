import React, { useEffect } from 'react';
import { useQuote } from '../context/QuoteContext';
import { Product } from '../types';

interface SEOHeadProps {
  title?: string;
  description?: string;
  canonicalUrl?: string;
  ogImage?: string;
  product?: Product | null;
}

export const SEOHead: React.FC<SEOHeadProps> = ({
  title,
  description,
  canonicalUrl,
  ogImage = '/icon.svg',
  product,
}) => {
  const { currentView, currentPath, selectedProduct, selectedCategory } = useQuote();

  const activeProduct = product || (currentView === 'product' ? selectedProduct : null);

  // Compute canonical URL
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://fertile-industrial.com';
  const fullCanonical = canonicalUrl || `${origin}${currentPath || '/'}`;

  // Dynamic Title & Description
  let pageTitle = 'Fertile | Commercial Hardware & Power Tools Supplier';
  let pageDescription = 'Commercial hardware and heavy-duty power tools supplier with dedicated Request for Quote (RFQ) catalog and wholesale bulk portal in Accra, Ghana.';

  if (activeProduct) {
    pageTitle = `${activeProduct.name} - ${activeProduct.sku} | Fertile`;
    pageDescription = `${activeProduct.shortDescription} Wholesale and retail supply with fast delivery across Ghana from Timber Market & Mamprobi depots.`;
  } else if (currentView === 'all-products') {
    const catText = selectedCategory && selectedCategory !== 'All Categories' ? selectedCategory : 'All Industrial Tools';
    pageTitle = `${catText} - Hardware & Equipment Catalog | Fertile`;
    pageDescription = `Browse high-performance ${catText.toLowerCase()} from top industrial brands. Instant RFQ quotation and tiered bulk pricing available.`;
  } else if (currentView === 'bulk-portal') {
    pageTitle = 'Wholesale Bulk Order Portal | Fertile B2B';
    pageDescription = 'High-speed wholesale matrix ordering system for verified building contractors and industrial trade accounts.';
  } else if (currentView === 'wholesale-apply') {
    pageTitle = 'Apply for Wholesale Trade Account & Credit Line | Fertile';
    pageDescription = 'Open a 30-day trade credit account with volume pricing tiers, dedicated depot account managers, and priority jobsite delivery.';
  } else if (currentView === 'my-quotes') {
    pageTitle = 'My Orders & Quotation History | Fertile';
    pageDescription = 'Track your orders, payment and dispatch status, commercial quotation requests, and pro-forma invoices.';
  } else if (currentView === 'depot-contact') {
    pageTitle = 'Depot Locations & Showrooms - Timber Market & Mamprobi | Fertile';
    pageDescription = 'Visit Fertile commercial depots in Timber Market and Mamprobi, Accra. Direct contractor sales and trade collections.';
  } else if (currentView === 'auth') {
    pageTitle = 'Sign In / Register Buyer Account | Fertile';
    pageDescription = 'Access commercial pricing, instant proforma quotes, and priority order dispatch.';
  }

  if (title) pageTitle = title;
  if (description) pageDescription = description;

  // Update document title and meta tags dynamically
  useEffect(() => {
    document.title = pageTitle;

    // Helper to update or create meta tags
    const setMetaTag = (nameAttr: string, key: string, content: string) => {
      let element = document.querySelector(`meta[${nameAttr}="${key}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(nameAttr, key);
        document.head.appendChild(element);
      }
      element.setAttribute('content', content);
    };

    // Standard Meta
    setMetaTag('name', 'description', pageDescription);
    setMetaTag('name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');

    // OpenGraph
    setMetaTag('property', 'og:title', pageTitle);
    setMetaTag('property', 'og:description', pageDescription);
    setMetaTag('property', 'og:url', fullCanonical);
    setMetaTag('property', 'og:type', activeProduct ? 'product' : 'website');
    setMetaTag('property', 'og:image', activeProduct?.image || ogImage);
    setMetaTag('property', 'og:site_name', 'Fertile');

    // Twitter
    setMetaTag('name', 'twitter:card', activeProduct ? 'summary_large_image' : 'summary');
    setMetaTag('name', 'twitter:title', pageTitle);
    setMetaTag('name', 'twitter:description', pageDescription);
    setMetaTag('name', 'twitter:image', activeProduct?.image || ogImage);

    // Canonical Link
    let canonicalTag = document.querySelector('link[rel="canonical"]');
    if (!canonicalTag) {
      canonicalTag = document.createElement('link');
      canonicalTag.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalTag);
    }
    canonicalTag.setAttribute('href', fullCanonical);

    // Dynamic Schema.org JSON-LD structured data
    let jsonLdScript = document.getElementById('schema-jsonld') as HTMLScriptElement;
    if (!jsonLdScript) {
      jsonLdScript = document.createElement('script');
      jsonLdScript.id = 'schema-jsonld';
      jsonLdScript.type = 'application/ld+json';
      document.head.appendChild(jsonLdScript);
    }

    // Build structured data array
    const schemas: Record<string, any>[] = [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'Fertile',
        url: origin,
        logo: `${origin}/icon.svg`,
        description: 'Leading commercial hardware and heavy-duty industrial equipment supplier in Ghana.',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Timber Market & Mamprobi Depots',
          addressLocality: 'Accra',
          addressRegion: 'Greater Accra',
          addressCountry: 'GH',
        },
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: '+233 24 498 1120',
          contactType: 'customer service',
          areaServed: 'GH',
          availableLanguage: ['English', 'Akan'],
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Fertile',
        url: origin,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${origin}/all-products?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: origin,
          },
          ...(currentView === 'all-products'
            ? [
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: selectedCategory || 'All Products',
                  item: `${origin}/all-products`,
                },
              ]
            : []),
          ...(activeProduct
            ? [
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: activeProduct.category,
                  item: `${origin}/all-products?category=${encodeURIComponent(activeProduct.category)}`,
                },
                {
                  '@type': 'ListItem',
                  position: 3,
                  name: activeProduct.name,
                  item: fullCanonical,
                },
              ]
            : []),
        ],
      },
    ];

    // If on a product page, add Product schema
    if (activeProduct) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: activeProduct.name,
        image: [activeProduct.image, ...(activeProduct.galleryImages || [])],
        description: activeProduct.shortDescription,
        sku: activeProduct.sku,
        mpn: activeProduct.sku,
        brand: {
          '@type': 'Brand',
          name: activeProduct.brand,
        },
        offers: {
          '@type': 'Offer',
          url: fullCanonical,
          priceCurrency: 'GHS',
          price: activeProduct.retailPrice.toFixed(2),
          priceValidUntil: '2027-12-31',
          itemCondition: 'https://schema.org/NewCondition',
          availability: activeProduct.stockStatus === 'in-stock' 
            ? 'https://schema.org/InStock' 
            : 'https://schema.org/PreOrder',
          seller: {
            '@type': 'Organization',
            name: 'Fertile',
          },
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: '4.9',
          reviewCount: '38',
        },
      });
    }

    // Include FAQ schema for commercial contractors
    if (currentView === 'catalog' || currentView === 'wholesale-apply') {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'What is the Minimum Order Quantity (MOQ) for wholesale tool pricing?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Each tool has an assigned commercial MOQ (typically 3 to 10 units). Approved contractors receive tiered volume discounts up to 40% below retail.',
            },
          },
          {
            '@type': 'Question',
            name: 'Where are the Fertile hardware depots located?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Fertile operates two central depots in Accra: the Main Timber Market Wholesale Depot and the Mamprobi Commercial Showroom, with direct jobsite fleet delivery across Greater Accra, Tema, and nationwide.',
            },
          },
          {
            '@type': 'Question',
            name: 'How does the Request for Quote (RFQ) process work?',
            acceptedAnswer: {
              '@type': 'Answer',
              text: 'Select your tools, customize quantities and delivery requirements in your Cart RFQ, and submit. Our commercial sales engineers return official formal quotations with payment and warranty certificates within 2 business hours.',
            },
          },
        ],
      });
    }

    jsonLdScript.textContent = JSON.stringify(schemas);
  }, [pageTitle, pageDescription, fullCanonical, ogImage, activeProduct, currentView, selectedCategory, origin]);

  return null;
};
