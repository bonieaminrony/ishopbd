import { beforeEach, describe, expect, it } from 'vitest';
import {
  arePartners,
  choicesOf,
  findFreeDeliveryPair,
  freeDeliveryOfferNote,
  partnerLinkUpdates,
  partnerSuggestions,
  setFreeDeliveryCatalog,
} from '../utils/freeDeliveryPartners';

const kettle = { id: 'k', name: 'Kettle', price: 890, stock: 5, freeDeliveryPartnerEnabled: true, freeDeliveryPartnerIds: ['h'] };
const heater = { id: 'h', name: 'Heater', price: 890, stock: 5, freeDeliveryPartnerEnabled: true, freeDeliveryPartnerIds: ['k'] };
const fan = { id: 'f', name: 'Fan', price: 500, stock: 5 };

describe('free delivery partners', () => {
  beforeEach(() => setFreeDeliveryCatalog([kettle, heater, fan]));

  it('finds a pair only when both products are in the order', () => {
    expect(findFreeDeliveryPair([{ product: kettle }])).toBeNull();
    expect(findFreeDeliveryPair([{ product: kettle }, { product: fan }])).toBeNull();
    expect(findFreeDeliveryPair([{ product: kettle }, { product: heater }])).not.toBeNull();
    expect(freeDeliveryOfferNote([{ product: kettle }, { product: heater }])).toBe('Kettle + Heater');
  });

  it('uses the latest product data, not an old copy saved in the cart', () => {
    const oldKettle = { id: 'k', name: 'Kettle', price: 890 };
    const oldHeater = { id: 'h', name: 'Heater', price: 890 };
    expect(findFreeDeliveryPair([{ product: oldKettle }, { product: oldHeater }])).not.toBeNull();
  });

  it('switching the offer off on either product ends the pair', () => {
    setFreeDeliveryCatalog([{ ...kettle, freeDeliveryPartnerEnabled: false }, heater, fan]);
    expect(arePartners(kettle, heater)).toBe(false);
    expect(partnerSuggestions([{ product: heater }])).toEqual([]);
  });

  it('a link written on one side works both ways', () => {
    setFreeDeliveryCatalog([kettle, { ...heater, freeDeliveryPartnerIds: [] }, fan]);
    expect(arePartners(heater, kettle)).toBe(true);
    expect(partnerSuggestions([{ product: heater }]).map((p) => p.id)).toEqual(['k']);
    expect(partnerSuggestions([{ product: kettle }]).map((p) => p.id)).toEqual(['h']);
  });

  it('suggests nothing once the pair is in the order, and skips products out of stock', () => {
    expect(partnerSuggestions([{ product: kettle }, { product: heater }])).toEqual([]);
    setFreeDeliveryCatalog([kettle, { ...heater, stock: 0 }, fan]);
    expect(partnerSuggestions([{ product: kettle }])).toEqual([]);
  });

  it('saving writes the link on both products and removes it on both', () => {
    const all = [kettle, { ...heater, freeDeliveryPartnerIds: [], freeDeliveryPartnerEnabled: undefined }, fan];
    const add = partnerLinkUpdates('k', ['h'], true, all);
    expect(add).toEqual([
      { id: 'k', freeDeliveryPartnerIds: ['h'], freeDeliveryPartnerEnabled: true },
      { id: 'h', freeDeliveryPartnerIds: ['k'], freeDeliveryPartnerEnabled: true },
    ]);
    const remove = partnerLinkUpdates('k', [], true, [kettle, heater, fan]);
    expect(remove).toEqual([
      { id: 'k', freeDeliveryPartnerIds: [], freeDeliveryPartnerEnabled: true },
      { id: 'h', freeDeliveryPartnerIds: [] },
    ]);
  });

  it('offers a choice only when the partner has more than one option in stock', () => {
    expect(choicesOf(kettle)).toEqual([]);
    const shirt = { id: 's', variants: [{ name: 'Black', stock: 2 }, { name: 'Ash', stock: 1 }, { name: 'Red', stock: 0 }] };
    expect(choicesOf(shirt).map((c) => c.label)).toEqual(['Black', 'Ash']);
  });
});
