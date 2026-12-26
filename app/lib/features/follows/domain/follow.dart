import 'package:equatable/equatable.dart';

import '../../perfume/domain/offer.dart';
import '../../perfume/domain/scent_family.dart';
import '../../search/domain/search_repository.dart';

const Set<OfferType> allTypes = {.bottle, .tester, .giftSet, .refill};

/// What someone wants to know about a perfume.
class const FollowChoice({
  /// Null: any size.
  final int? sizeMl,

  /// The price to be told at, without delivery. Null: followed, without alerts.
  final int? targetCents,
  final Set<OfferType> types = allTypes,
}) extends Equatable {
  @override
  List<Object?> get props => [sizeMl, targetCents, types];
}

/// A perfume someone follows (the view `my_follows`).
class const Follow({
  required final int perfumeId,
  final String? brand,
  required final String name,
  required final String concentration,
  final String gender = '',
  final ScentFamily? family,
  required final FollowChoice choice,

  /// The cheapest in stock of what was chosen.
  final LowestOffer? lowest,
}) extends Equatable {
  bool get reached => switch ((choice.targetCents, lowest?.cents)) {
    (final target?, final cents?) => cents <= target,
    _ => false,
  };

  @override
  List<Object?> get props => [
    perfumeId,
    brand,
    name,
    concentration,
    gender,
    family,
    choice,
    lowest,
  ];
}

/// Those that reached their target first; otherwise as they were.
List<Follow> reachedFirst(List<Follow> follows) => [
  for (final follow in follows)
    if (follow.reached) follow,
  for (final follow in follows)
    if (!follow.reached) follow,
];
