// WhatsApp ordering link used by product pages and cards.
export const FBS_WHATSAPP_NUMBER = '233591777898';

export function orderOnWhatsAppUrl(product: { name: string; sku: string }): string {
  const text = `Hello, I would like to order: ${product.name} (${product.sku})`;
  return `https://wa.me/${FBS_WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}
