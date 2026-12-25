import 'package:equatable/equatable.dart';

import 'offer.dart';
import 'perfume.dart';
import 'price_history.dart';

class const PerfumeDetails({
  required final Perfume perfume,
  required final List<Offer> offers,
  required final List<LowestPrice> lowest,
}) extends Equatable {
  @override
  List<Object?> get props => [perfume, offers, lowest];
}

/// How reading a shop went: `reading` means someone else is, just now.
enum ShopStatus { fresh, updated, reading, failed, paused }

class const Refresh({
  /// Another id when two perfumes turned out to be one.
  required final int perfume,
  required final Map<String, ShopStatus> shops,
});

abstract interface class PerfumeRepository {
  /// What is saved; null when there is no such perfume.
  Future<PerfumeDetails?> load(int id);

  /// The last year's prices of one size.
  Future<List<PricePoint>> history(int id, int sizeMl);

  /// Has the shops' pages read again where that is due.
  Future<Refresh> refresh(int id);
}
