import 'dart:async';

import 'package:clock/clock.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';

Offer offer(
  int id, {
  OfferType type = .bottle,
  int price = 9000,
  int? delivery = 0,
  int? size = 80,
  bool inStock = true,
  String shop = 'primor',
  String? contents,
  Duration age = const Duration(minutes: 3),
}) => Offer(
  id: id,
  shopName: shopNames[shop]!,
  url: 'https://shop.example/$id',
  sizeMl: size,
  type: type,
  priceCents: price,
  deliveryCents: delivery,
  contents: contents,
  inStock: inStock,
  checkedAt: clock.now().subtract(age),
);

LowestPrice lowest(OfferType? type, int? size, int cents) => LowestPrice(
  type: type,
  sizeMl: size,
  cents: cents,
  seenAt: DateTime(2026, 12, 20),
);

const linterdit = Perfume(
  id: 1,
  brand: 'Givenchy',
  name: "L'Interdit",
  concentration: 'eau de parfum',
  gender: 'w',
);

PerfumeDetails details({
  Perfume perfume = linterdit,
  List<Offer> offers = const [],
  List<LowestPrice> lowest = const [],
}) => PerfumeDetails(perfume: perfume, offers: offers, lowest: lowest);

/// What is saved, and a refresh that ends when the test says so.
class FakePerfumes implements PerfumeRepository {
  PerfumeDetails? saved = details();
  Object? loadError;
  Completer<Refresh> refreshing = Completer();
  final refreshed = <int>[];

  @override
  Future<PerfumeDetails?> load(int id) async {
    if (loadError case final error?) return await Future.error(error);
    return saved;
  }

  @override
  Future<Refresh> refresh(int id) {
    refreshed.add(id);
    return refreshing.future;
  }

  void finish([
    Map<String, ShopStatus> shops = const {'primor': .updated},
    int perfume = 1,
  ]) => refreshing.complete(Refresh(perfume: perfume, shops: shops));
}
