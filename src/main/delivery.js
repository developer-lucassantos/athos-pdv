import { normalizeDeliveryConfig } from './delivery-config.js';

const APP_USER_AGENT = 'SistemaDePedidosAthos/1.0 (desktop-app)';

const inMemoryGeocodeCache = new Map();
const storeCoordinatesCache = new Map();

function normalizeCep(cep) {
  return String(cep || '').replace(/\D/g, '');
}

function uniqueNonEmpty(values) {
  return Array.from(
    new Set(
      values
        .map((value) => String(value || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
    )
  );
}

function isCepInLocalZone(cep, localZoneCepPrefixes = []) {
  const normalizedCep = normalizeCep(cep);
  return localZoneCepPrefixes.some((prefix) => normalizedCep.startsWith(prefix));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return response;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function lookupCepDetails(cep) {
  const normalizedCep = normalizeCep(cep);

  if (normalizedCep.length !== 8) {
    throw new Error('CEP inválido.');
  }

  const response = await fetchWithTimeout(`https://viacep.com.br/ws/${normalizedCep}/json/`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error('Não foi possível consultar o CEP.');
  }

  const data = await response.json();

  if (data.erro) {
    throw new Error('CEP não encontrado.');
  }

  return {
    cep: normalizedCep,
    street: data.logradouro || '',
    neighborhood: data.bairro || '',
    city: data.localidade || '',
    state: data.uf || '',
    addressBaseLabel: [data.logradouro, data.bairro, `${data.localidade} - ${data.uf}`]
      .filter(Boolean)
      .join(', '),
    addressLabel: [data.logradouro, data.bairro, `${data.localidade} - ${data.uf}`, normalizedCep]
      .filter(Boolean)
      .join(', '),
  };
}

async function searchAddress(query) {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'br',
    addressdetails: '1',
  });

  const response = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'Accept-Language': 'pt-BR',
      'User-Agent': APP_USER_AGENT,
      Referer: 'app://sistema-de-pedidos-athos',
    },
  });

  if (!response.ok) {
    throw new Error('Não foi possível geolocalizar o endereço.');
  }

  const results = await response.json();
  const firstResult = Array.isArray(results) ? results[0] : null;

  if (!firstResult) {
    return null;
  }

  return {
    latitude: Number(firstResult.lat),
    longitude: Number(firstResult.lon),
  };
}

async function geocodeAddress(query, fallbackQueries = []) {
  const candidates = uniqueNonEmpty([query, ...fallbackQueries]);

  for (const candidate of candidates) {
    if (inMemoryGeocodeCache.has(candidate)) {
      return inMemoryGeocodeCache.get(candidate);
    }

    const coordinates = await searchAddress(candidate);

    if (coordinates) {
      inMemoryGeocodeCache.set(candidate, coordinates);
      return coordinates;
    }
  }

  throw new Error('Endereço não encontrado no mapa.');
}

function toRadians(value) {
  return (value * Math.PI) / 180;
}

function calculateDistanceKm(origin, destination) {
  const earthRadiusKm = 6371;
  const deltaLat = toRadians(destination.latitude - origin.latitude);
  const deltaLon = toRadians(destination.longitude - origin.longitude);
  const originLat = toRadians(origin.latitude);
  const destinationLat = toRadians(destination.latitude);

  const a =
    Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
    Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2) * Math.cos(originLat) * Math.cos(destinationLat);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function resolveDeliveryFee(distanceKm, pricingRules) {
  const matchedRule = pricingRules.find((rule) => distanceKm <= rule.maxDistanceKm);
  return matchedRule ? matchedRule.fee : null;
}

async function getStoreCoordinates(storeAddressQuery) {
  if (!storeCoordinatesCache.has(storeAddressQuery)) {
    const cleanedQuery = String(storeAddressQuery || '').replace(/\b\d{5}-?\d{3}\b/g, '').replace(/\s+/g, ' ').trim();
    const parts = cleanedQuery
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const road = parts[0] || cleanedQuery;
    const cityState = parts.find((part) => /\b[A-Z]{2}\b/.test(part)) || '';
    const country = parts[parts.length - 1] || 'Brasil';

    storeCoordinatesCache.set(
      storeAddressQuery,
      geocodeAddress(storeAddressQuery, [
        cleanedQuery,
        [road, cityState, country].filter(Boolean).join(', '),
        [road, country].filter(Boolean).join(', '),
      ])
    );
  }

  return storeCoordinatesCache.get(storeAddressQuery);
}

export async function calculateDeliveryByCep(cep, deliveryConfigInput) {
  const deliveryConfig = normalizeDeliveryConfig(deliveryConfigInput);
  const cepDetails = await lookupCepDetails(cep);

  if (isCepInLocalZone(cepDetails.cep, deliveryConfig.localZoneCepPrefixes)) {
    return {
      success: true,
      serviceable: true,
      cep: cepDetails.cep,
      address_base: cepDetails.addressBaseLabel,
      address: cepDetails.addressLabel,
      distance_km: 0,
      fee: deliveryConfig.localZoneFee,
      local_zone: true,
    };
  }

  const addressQuery = [cepDetails.street, cepDetails.neighborhood, cepDetails.city, cepDetails.state, cepDetails.cep, 'Brasil']
    .filter(Boolean)
    .join(', ');
  const destinationFallbackQueries = [
    [cepDetails.street, cepDetails.city, cepDetails.state, 'Brasil'].filter(Boolean).join(', '),
    [cepDetails.street, cepDetails.city, 'Brasil'].filter(Boolean).join(', '),
    [cepDetails.city, cepDetails.state, cepDetails.cep, 'Brasil'].filter(Boolean).join(', '),
  ];

  let storeCoordinates;
  let destinationCoordinates;

  try {
    [storeCoordinates, destinationCoordinates] = await Promise.all([
      getStoreCoordinates(deliveryConfig.storeAddressQuery),
      geocodeAddress(addressQuery, destinationFallbackQueries),
    ]);
  } catch (error) {
    return {
      success: false,
      serviceable: false,
      error: 'CEP encontrado, mas não foi possível calcular a distância no mapa.',
      address_base: cepDetails.addressBaseLabel,
      address: cepDetails.addressLabel,
      cep: cepDetails.cep,
    };
  }

  const distanceKm = calculateDistanceKm(storeCoordinates, destinationCoordinates);
  const fee = resolveDeliveryFee(distanceKm, deliveryConfig.pricingRules);

  if (fee === null) {
    const maxDistanceKm = deliveryConfig.pricingRules[deliveryConfig.pricingRules.length - 1].maxDistanceKm;

    return {
      success: false,
      error: `Entrega disponível apenas até ${String(maxDistanceKm).replace('.', ',')} km.`,
      serviceable: false,
      distance_km: Number(distanceKm.toFixed(2)),
      address_base: cepDetails.addressBaseLabel,
      address: cepDetails.addressLabel,
      cep: cepDetails.cep,
    };
  }

  return {
    success: true,
    serviceable: true,
    cep: cepDetails.cep,
    address_base: cepDetails.addressBaseLabel,
    address: cepDetails.addressLabel,
    distance_km: Number(distanceKm.toFixed(2)),
    fee,
  };
}
