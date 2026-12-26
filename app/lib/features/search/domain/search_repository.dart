import 'package:equatable/equatable.dart';

import '../../perfume/domain/offer.dart';
import '../../perfume/domain/scent_family.dart';

/// A perfume in the search results, with what its lowest price is for.
class const PerfumeSummary({
  required final int id,
  final String? brand,
  required final String name,
  required final String concentration,
  final String gender = '',
  final ScentFamily? family,
  final LowestOffer? lowest,
}) extends Equatable {
  @override
  List<Object?> get props => [
    id,
    brand,
    name,
    concentration,
    gender,
    family,
    lowest,
  ];
}

/// The cheapest offer in stock, without delivery.
class const LowestOffer({
  required final int cents,
  required final OfferType type,
  required final int? sizeMl,

  /// The shop orders it only once it is bought: weeks to arrive.
  final bool preOrder = false,

  /// Only for what is followed: a search does not say it.
  final String? shopName,
  required final DateTime checkedAt,
}) extends Equatable {
  @override
  List<Object?> get props => [
    cents,
    type,
    sizeMl,
    preOrder,
    shopName,
    checkedAt,
  ];
}

/// The most a search answers with: the `max` of `search_perfumes`.
const searchLimit = 30;

abstract interface class SearchRepository {
  Future<List<PerfumeSummary>> search(String query);
}
