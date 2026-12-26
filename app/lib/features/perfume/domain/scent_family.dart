/// The four colours a family can have.
enum Scent { floral, fresh, amber, citrus }

/// Scento's fourteen families, read from its API on 2026-12-26, and three the
/// shops write that are none of them. One that is not here is treated as not
/// known.
enum ScentFamily(final String saved, final Scent scent) {
  citrus('Sunlit Citrus', .citrus),
  fruity('Orchard Fruit', .citrus),
  green('Green Leaf', .fresh),
  marine('Salt & Mineral', .fresh),
  musk('Skin Musk', .fresh),
  floral('Petal Garden', .floral),
  whiteFlowers('White Bloom', .floral),
  powdery('Powder Veil', .floral),
  spicy('Spice Route', .amber),
  woody('Wood & Root', .amber),
  leather('Smoke & Leather', .amber),
  amber('Amber & Resin', .amber),
  sweet('Velvet Sweet', .amber),
  oud('Oud Court', .amber),
  aromatic('Aromatic', .fresh),
  fresh('Fresh', .fresh),
  chypre('Chypre', .amber);

  static ScentFamily? fromSaved(String? name) {
    for (final family in values) {
      if (family.saved == name) return family;
    }
    return null;
  }
}
