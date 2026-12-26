import 'package:equatable/equatable.dart';

import '../../perfume/domain/offer.dart';

/// A perfume in the search results, with what its lowest price is for.
class const PerfumeSummary({
  required final int id,
  final String? brand,
  required final String name,
  required final String concentration,
  final String gender = '',
  final LowestOffer? lowest,
}) extends Equatable {
  @override
  List<Object?> get props => [id, brand, name, concentration, gender, lowest];
}

/// The cheapest offer in stock, delivery included when it is known.
class const LowestOffer({
  required final int cents,
  required final OfferType type,
  required final int? sizeMl,
  required final bool deliveryKnown,

  /// The shop orders it only once it is bought: weeks to arrive.
  final bool preOrder = false,
  required final DateTime checkedAt,
}) extends Equatable {
  @override
  List<Object?> get props => [
    cents,
    type,
    sizeMl,
    deliveryKnown,
    preOrder,
    checkedAt,
  ];
}

/// The most a search answers with: the `max` of `search_perfumes`.
const searchLimit = 30;

abstract interface class SearchRepository {
  Future<List<PerfumeSummary>> search(String query);
}
