import 'package:equatable/equatable.dart';

import '../../perfume/domain/offer.dart';
import 'device_push.dart';

/// A price that reached a target (the view `my_alerts`).
class const PriceAlert({
  required final int id,
  required final int perfumeId,
  final String? brand,
  required final String name,
  required final String concentration,
  final String gender = '',
  required final String shopName,
  required final OfferType type,
  required final int? sizeMl,

  /// Without delivery when that is not known.
  required final int totalCents,
  required final bool deliveryKnown,

  /// The shop orders it only once it is bought: weeks to arrive.
  final bool preOrder = false,
  required final DateTime createdAt,
  required final bool read,
}) extends Equatable {
  PriceAlert get asRead => PriceAlert(
    id: id,
    perfumeId: perfumeId,
    brand: brand,
    name: name,
    concentration: concentration,
    gender: gender,
    shopName: shopName,
    type: type,
    sizeMl: sizeMl,
    totalCents: totalCents,
    deliveryKnown: deliveryKnown,
    preOrder: preOrder,
    createdAt: createdAt,
    read: true,
  );

  @override
  List<Object?> get props => [
    id,
    perfumeId,
    brand,
    name,
    concentration,
    gender,
    shopName,
    type,
    sizeMl,
    totalCents,
    deliveryKnown,
    preOrder,
    createdAt,
    read,
  ];
}

/// The signed-in account's own.
abstract interface class AlertsRepository {
  /// The newest first.
  Future<List<PriceAlert>> load();

  Future<void> markRead(List<int> ids);

  /// The public key devices subscribe with.
  Future<String> pushKey();

  /// [language]: of this device's notifications, 'pt' or 'en'.
  Future<void> saveDevice(PushDevice device, String language);

  /// Sends it a notification. False when the device gets none any more.
  Future<bool> testDevice(String endpoint);

  Future<void> removeDevice(String endpoint);
}
