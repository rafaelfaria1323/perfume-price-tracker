import 'dart:async';

import 'package:clock/clock.dart';
import 'package:perfume_price_tracker/features/alerts/domain/alerts_repository.dart';
import 'package:perfume_price_tracker/features/alerts/domain/device_push.dart';
import 'package:perfume_price_tracker/features/follows/domain/follow.dart';
import 'package:perfume_price_tracker/features/follows/domain/follows_repository.dart';
import 'package:perfume_price_tracker/features/perfume/domain/offer.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume.dart';
import 'package:perfume_price_tracker/features/perfume/domain/perfume_repository.dart';
import 'package:perfume_price_tracker/features/perfume/domain/price_history.dart';
import 'package:perfume_price_tracker/features/perfume/domain/scent_family.dart';
import 'package:perfume_price_tracker/features/search/domain/search_repository.dart';

Offer offer(
  int id, {
  OfferType type = .bottle,
  int price = 9000,
  int? size = 80,
  bool inStock = true,
  String shop = 'primor',
  String? contents,
  bool preOrder = false,
  Duration age = const Duration(minutes: 3),
}) => Offer(
  id: id,
  shopName: shopNames[shop]!,
  url: 'https://shop.example/$id',
  sizeMl: size,
  type: type,
  priceCents: price,
  contents: contents,
  inStock: inStock,
  preOrder: preOrder,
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
  Map<int, List<PricePoint>> points = const {};
  Object? historyError;

  @override
  Future<PerfumeDetails?> load(int id) async {
    if (loadError case final error?) return await Future.error(error);
    return saved;
  }

  @override
  Future<List<PricePoint>> history(int id, int sizeMl) async {
    if (historyError case final error?) return await Future.error(error);
    return points[sizeMl] ?? const [];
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

/// A day of December 2026.
PricePoint point(int day, int cents, [OfferType type = .bottle]) =>
    PricePoint(day: DateTime.utc(2026, 12, day), type: type, cents: cents);

FollowChoice choice({
  int? sizeMl,
  int? targetCents,
  Set<OfferType> types = allTypes,
}) => FollowChoice(sizeMl: sizeMl, targetCents: targetCents, types: types);

Follow follow(
  int perfumeId, {
  String? brand = 'Givenchy',
  String name = "L'Interdit",
  int? sizeMl,
  int? targetCents,
  Set<OfferType> types = allTypes,
  int? lowestCents,
  bool preOrder = false,
  ScentFamily? family,
}) => Follow(
  perfumeId: perfumeId,
  brand: brand,
  name: name,
  concentration: 'eau de parfum',
  gender: 'w',
  family: family,
  choice: choice(sizeMl: sizeMl, targetCents: targetCents, types: types),
  lowest: lowestCents == null
      ? null
      : LowestOffer(
          cents: lowestCents,
          type: .tester,
          sizeMl: 80,
          preOrder: preOrder,
          shopName: 'Primor',
          checkedAt: clock.now().subtract(const Duration(hours: 2)),
        ),
);

class FakeFollows implements FollowsRepository {
  List<Follow> follows = const [];
  Object? error;

  /// Saving ends when the test says so.
  Completer<void>? saving;

  @override
  Future<List<Follow>> load() async {
    if (error case final error?) return await Future.error(error);
    return follows;
  }

  @override
  Future<void> save(int perfumeId, FollowChoice choice) async {
    await saving?.future;
    if (error case final error?) return await Future.error(error);
    follows = [
      for (final other in follows)
        if (other.perfumeId != perfumeId) other,
      follow(
        perfumeId,
        sizeMl: choice.sizeMl,
        targetCents: choice.targetCents,
        types: choice.types,
      ),
    ];
  }

  @override
  Future<void> remove(int perfumeId) async {
    if (error case final error?) return await Future.error(error);
    follows = [
      for (final other in follows)
        if (other.perfumeId != perfumeId) other,
    ];
  }
}

PriceAlert alert(
  int id, {
  String concentration = 'eau de parfum',
  OfferType type = .tester,
  int? sizeMl = 80,
  bool preOrder = false,
  bool read = false,
  ScentFamily? family,
}) => PriceAlert(
  id: id,
  perfumeId: 1,
  brand: 'Givenchy',
  name: "L'Interdit",
  concentration: concentration,
  gender: 'w',
  family: family,
  shopName: 'Primor',
  type: type,
  sizeMl: sizeMl,
  priceCents: 7499,
  preOrder: preOrder,
  createdAt: DateTime(2026, 12, 25, 8, 5),
  read: read,
);

class FakeAlerts implements AlertsRepository {
  List<PriceAlert> alerts = const [];
  Object? error;
  final markedRead = <int>[];
  final tested = <String>[];
  Object? testError;
  bool knowsDevice = true;

  /// A test ends when the test says so.
  Completer<void>? testing;
  Object? keyError;

  /// The key comes when the test says so.
  Completer<void>? keyComing;

  /// Saving a device ends when the test says so.
  Completer<void>? saving;

  /// The language of each device's notifications.
  final devices = <String, String>{};

  @override
  Future<List<PriceAlert>> load() async {
    if (error case final error?) return await Future.error(error);
    return alerts;
  }

  @override
  Future<void> markRead(List<int> ids) async {
    if (error case final error?) return await Future.error(error);
    markedRead.addAll(ids);
  }

  @override
  Future<String> pushKey() async {
    await keyComing?.future;
    if (error ?? keyError case final error?) return await Future.error(error);
    return 'key';
  }

  @override
  Future<void> saveDevice(PushDevice device, String language) async {
    await saving?.future;
    if (error case final error?) return await Future.error(error);
    devices[device.endpoint] = language;
  }

  @override
  Future<bool> testDevice(String endpoint) async {
    tested.add(endpoint);
    await testing?.future;
    if (testError case final error?) return await Future.error(error);
    return knowsDevice;
  }

  @override
  Future<void> removeDevice(String endpoint) async {
    if (error case final error?) return await Future.error(error);
    devices.remove(endpoint);
  }
}

class FakePush implements DevicePush {
  PushStatus current = .off;
  bool refuses = false;
  bool asked = false;
  String? key;

  @override
  Future<PushStatus> status() async => current;

  @override
  Future<String?> endpoint() async =>
      current == .on ? 'https://push.example/1' : null;

  @override
  Future<void> allow() async {
    asked = true;
    if (!refuses) return;
    current = .denied;
    return await Future.error(StateError('permission denied'));
  }

  @override
  Future<PushDevice> turnOn(String publicKey) async {
    key = publicKey;
    current = .on;
    return (
      endpoint: 'https://push.example/1',
      p256dh: 'p',
      auth: 'a',
      app: 'https://app.example',
    );
  }

  @override
  Future<void> turnOff() async => current = .off;
}
