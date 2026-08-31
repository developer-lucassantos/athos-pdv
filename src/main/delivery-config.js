export const DEFAULT_DELIVERY_CONFIG = Object.freeze({
  storeAddressQuery: 'R. Padre Jacinto de Carvalhais, 51A - Jardim Santo Andre, São Paulo - SP, 08391-350, Brasil',
  localZoneCepPrefixes: ['08391'],
  localZoneFee: 3,
  pricingRules: [
    { maxDistanceKm: 3, fee: 3 },
    { maxDistanceKm: 5, fee: 5 },
  ],
});

function toPositiveNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function normalizeDeliveryConfig(rawConfig) {
  const storeAddressQuery = String(rawConfig?.storeAddressQuery ?? DEFAULT_DELIVERY_CONFIG.storeAddressQuery).trim();
  const localZoneFee = toPositiveNumber(rawConfig?.localZoneFee ?? DEFAULT_DELIVERY_CONFIG.localZoneFee);
  const localZoneCepPrefixes = Array.from(
    new Set(
      (Array.isArray(rawConfig?.localZoneCepPrefixes) ? rawConfig.localZoneCepPrefixes : DEFAULT_DELIVERY_CONFIG.localZoneCepPrefixes)
        .map((prefix) => String(prefix || '').replace(/\D/g, '').trim())
        .filter((prefix) => prefix.length >= 5)
    )
  );

  if (!storeAddressQuery) {
    throw new Error('Informe o endereço base da loja para calcular o frete.');
  }

  if (!localZoneFee) {
    throw new Error('Informe uma taxa válida para a zona local.');
  }

  const rawRules = Array.isArray(rawConfig?.pricingRules) ? rawConfig.pricingRules : DEFAULT_DELIVERY_CONFIG.pricingRules;

  const pricingRules = rawRules
    .map((rule) => ({
      maxDistanceKm: toPositiveNumber(rule?.maxDistanceKm),
      fee: toPositiveNumber(rule?.fee),
    }))
    .filter((rule) => rule.maxDistanceKm !== null && rule.fee !== null)
    .sort((a, b) => a.maxDistanceKm - b.maxDistanceKm);

  if (!pricingRules.length) {
    throw new Error('Cadastre pelo menos uma faixa de frete.');
  }

  for (let index = 1; index < pricingRules.length; index += 1) {
    if (pricingRules[index].maxDistanceKm <= pricingRules[index - 1].maxDistanceKm) {
      throw new Error('As faixas de distância precisam estar em ordem crescente e sem repetições.');
    }
  }

  return {
    storeAddressQuery,
    localZoneCepPrefixes,
    localZoneFee,
    pricingRules,
  };
}
