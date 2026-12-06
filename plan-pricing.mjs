export const premiumOffer = Object.freeze({regularCents:1990,promoCents:490,intervalMonths:1});

export function priceInReais(cents) {
  return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents / 100);
}
