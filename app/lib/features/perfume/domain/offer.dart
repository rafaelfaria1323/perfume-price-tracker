import 'package:equatable/equatable.dart';

enum OfferType(final String code) {
  bottle('bottle'),
  tester('tester'),
  giftSet('gift_set'),
  refill('refill');

  static OfferType fromCode(String code) =>
      values.firstWhere((type) => type.code == code);
}

/// The shops, by their id in the database.
const shopNames = {
  'primor': 'Primor',
  'pc': 'Perfumes & Companhia',
  'cheprofumo': 'Che Profumo',
  'myorigines': 'My Origines',
  'acque': 'Acque Profumeria',
  'liberty': 'Liberty Niche Boutique',
  'scentamor': 'Scentamor',
  'parfumgroup': 'ParfumGroup',
  'parfumdreams': 'Parfumdreams',
  'newscent': 'Newscent',
  'arabicparfums': 'Arabic Parfums',
  'perfumesclub': 'Perfume\'s Club',
  'douglas': 'Douglas',
  'druni': 'Druni',
  'easycosmetic': 'easyCosmetic',
  'tendance': 'Tendance Parfums',
  'beautytheshop': 'Beauty The Shop',
  'incenza': 'Incenza',
  'almacen': 'Almacén de Perfumes',
};

/// One size of a perfume in one shop (the view `perfume_offers`).
class const Offer({
  required final int id,
  required final String shopName,
  required final String url,

  /// Null for a gift set whose page does not say it.
  required final int? sizeMl,
  required final OfferType type,

  /// Without delivery, which depends on the address.
  required final int priceCents,

  /// What a gift set holds, when the page says it; [noCap] for a tester
  /// without one.
  final String? contents,
  required final bool inStock,

  /// The shop orders it only once it is bought: weeks to arrive.
  final bool preOrder = false,
  required final DateTime checkedAt,
}) extends Equatable {
  factory Offer.fromJson(Map<String, dynamic> json) => Offer(
    id: json['offer_id'] as int,
    shopName: json['shop_name'] as String,
    url: json['url'] as String,
    sizeMl: json['size_ml'] as int?,
    type: OfferType.fromCode(json['offer_type'] as String),
    priceCents: json['price_cents'] as int,
    contents: json['contents'] as String?,
    inStock: json['in_stock'] as bool,
    preOrder: json['pre_order'] as bool,
    checkedAt: DateTime.parse(json['checked_at'] as String),
  );

  /// The columns [Offer.fromJson] reads.
  static const columns =
      'offer_id, shop_name, url, size_ml, offer_type, price_cents, '
      'contents, in_stock, pre_order, checked_at';

  /// What the database writes in [contents] for a bottle without its cap.
  static const noCap = 'no cap';

  /// Its delivery page leaves islands out.
  bool get notToIslands => shopName == shopNames['parfumgroup'];

  @override
  List<Object?> get props => [
    id,
    shopName,
    url,
    sizeMl,
    type,
    priceCents,
    contents,
    inStock,
    preOrder,
    checkedAt,
  ];
}

/// The lowest price seen in stock for a size, without delivery
/// (`perfume_lowest`). A null [type] is the lowest of every type.
class const LowestPrice({
  required final OfferType? type,
  required final int? sizeMl,
  required final int cents,
  required final DateTime seenAt,
}) extends Equatable {
  factory LowestPrice.fromJson(Map<String, dynamic> json) => LowestPrice(
    type: switch (json['offer_type']) {
      final String code => OfferType.fromCode(code),
      _ => null,
    },
    sizeMl: json['size_ml'] as int?,
    cents: json['lowest_cents'] as int,
    seenAt: DateTime.parse(json['observed_at'] as String),
  );

  @override
  List<Object?> get props => [type, sizeMl, cents, seenAt];
}
