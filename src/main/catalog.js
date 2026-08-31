/**
 * Cardápio padrão Master Burger para implantação rápida.
 * Ajustes finos podem ser feitos no módulo Produtos após instalar.
 */
const defaultCatalogProducts = [
  // Lanches
  {
    name: 'Big Master',
    description: 'Promoção disponível: 2 por 30.',
    type: 'lanche',
    size: 'unico',
    price: 15.99,
  },
  {
    name: 'Big Master (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 27.99,
  },
  {
    name: 'Salad Master',
    description: '',
    type: 'lanche',
    size: 'unico',
    price: 9.99,
  },
  {
    name: 'Salad Master (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 21.99,
  },
  {
    name: 'Tasty Master',
    description: '',
    type: 'lanche',
    size: 'unico',
    price: 9.99,
  },
  {
    name: 'Tasty Master (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 21.99,
  },
  {
    name: 'Master Queijo Bacon Duplo',
    description: 'Promoção disponível: 2 por 30.',
    type: 'lanche',
    size: 'unico',
    price: 15.99,
  },
  {
    name: 'Master Queijo Bacon Duplo (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 27.99,
  },
  {
    name: 'Master Bacon Jr',
    description: '',
    type: 'lanche',
    size: 'unico',
    price: 9.99,
  },
  {
    name: 'Master Bacon Jr (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 21.99,
  },
  {
    name: 'Master Cheddar Bacon Duplo',
    description: 'Promoção disponível: 2 por 30.',
    type: 'lanche',
    size: 'unico',
    price: 15.99,
  },
  {
    name: 'Master Cheddar Bacon Duplo (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 27.99,
  },
  {
    name: 'Master Cheddar Jr',
    description: '',
    type: 'lanche',
    size: 'unico',
    price: 9.99,
  },
  {
    name: 'Master Cheddar Jr (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 21.99,
  },
  {
    name: 'Master Chicken Jr',
    description: '',
    type: 'lanche',
    size: 'unico',
    price: 9.99,
  },
  {
    name: 'Master Chicken Jr (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 21.99,
  },
  {
    name: 'Master Rodeio Duplo',
    description: 'Promoção disponível: 2 por 30.',
    type: 'lanche',
    size: 'unico',
    price: 15.99,
  },
  {
    name: 'Master Rodeio Duplo (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 27.99,
  },
  {
    name: 'Master Rodeio Jr',
    description: '',
    type: 'lanche',
    size: 'unico',
    price: 9.99,
  },
  {
    name: 'Master Rodeio Jr (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 21.99,
  },
  {
    name: 'Cheeseburguer Duplo',
    description: 'Promoção disponível: 2 por 30.',
    type: 'lanche',
    size: 'unico',
    price: 15.99,
  },
  {
    name: 'Cheeseburguer Duplo (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 27.99,
  },
  {
    name: 'Cheeseburguer',
    description: 'Promoção disponível: 2 por 30.',
    type: 'lanche',
    size: 'unico',
    price: 15.99,
  },
  {
    name: 'Cheeseburguer (Combo)',
    description: 'Combo inclui lanche + refrigerante + batata.',
    type: 'lanche',
    size: 'unico',
    price: 27.99,
  },

  // Porções
  {
    name: 'Batata Média',
    description: '',
    type: 'porcao',
    size: 'unico',
    price: 6.0,
  },
  {
    name: 'Batata Cone',
    description: 'Cheddar + Bacon.',
    type: 'porcao',
    size: 'unico',
    price: 15.0,
  },
  {
    name: 'Batata Master Cheddar',
    description: '',
    type: 'porcao',
    size: 'P',
    price: 10.0,
  },
  {
    name: 'Batata Master Cheddar',
    description: '',
    type: 'porcao',
    size: 'M',
    price: 20.0,
  },
  {
    name: 'Batata Master Cheddar',
    description: '',
    type: 'porcao',
    size: 'G',
    price: 30.0,
  },

  // Bebidas
  {
    name: 'Refrigerante',
    description: '',
    type: 'bebida',
    size: '200ml',
    price: 4.0,
  },
  {
    name: 'Refrigerante',
    description: '',
    type: 'bebida',
    size: '350ml',
    price: 6.0,
  },
  {
    name: 'Refrigerante',
    description: '',
    type: 'bebida',
    size: '1L',
    price: 12.0,
  },
  {
    name: 'Coca-Cola',
    description: '',
    type: 'bebida',
    size: '2L',
    price: 18.0,
  },
  {
    name: 'Guaraná',
    description: '',
    type: 'bebida',
    size: '2L',
    price: 16.0,
  },
  {
    name: 'Suco',
    description: '',
    type: 'bebida',
    size: '400ml',
    price: 5.0,
  },
];

export function getDefaultCatalogProducts() {
  return defaultCatalogProducts.map((product) => ({ ...product }));
}

const ricaParmegianaCatalogProducts = [
  { name: 'Parmegiana Tradicional Carne', description: '', type: 'lanche', size: 'unico', price: 38.9 },
  { name: 'Parmegiana Tradicional Frango', description: '', type: 'lanche', size: 'unico', price: 35.9 },
  { name: 'Suprema de Carne', description: '', type: 'lanche', size: 'unico', price: 42.0 },
  { name: 'Suprema Frango', description: '', type: 'lanche', size: 'unico', price: 37.0 },
  { name: 'Acebolado Carne', description: '', type: 'lanche', size: 'unico', price: 28.0 },
  { name: 'Acebolado Frango', description: '', type: 'lanche', size: 'unico', price: 28.0 },
  { name: 'Cavalo Carne', description: '', type: 'lanche', size: 'unico', price: 28.0 },
  { name: 'Frango Cavalo', description: '', type: 'lanche', size: 'unico', price: 28.0 },
  { name: 'Milanesa Carne', description: '', type: 'lanche', size: 'unico', price: 35.0 },
  { name: 'Milanesa Frango', description: '', type: 'lanche', size: 'unico', price: 30.0 },
  { name: 'Isca Frango', description: '', type: 'lanche', size: 'unico', price: 28.0 },
  { name: 'Isca Carne', description: '', type: 'lanche', size: 'unico', price: 33.0 },

  { name: 'Coca Lata', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Fanta Laranja Lata', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Sprite Lata', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Guarana Lata', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Suco Lata', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Agua com Gas', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Agua sem Gas', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Coca KS', description: '', type: 'bebida', size: 'unico', price: 5.0 },
  { name: 'Coca Cola Litro', description: '', type: 'bebida', size: 'unico', price: 10.0 },
  { name: 'Coca Cola 2 Litros', description: '', type: 'bebida', size: 'unico', price: 15.0 },
];

export function getCatalogPresetProducts(preset = 'default') {
  const normalizedPreset = String(preset || 'default').trim().toLowerCase();

  if (normalizedPreset === 'rica-parmegiana') {
    return ricaParmegianaCatalogProducts.map((product) => ({ ...product }));
  }

  return getDefaultCatalogProducts();
}
