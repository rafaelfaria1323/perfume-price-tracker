import 'package:equatable/equatable.dart';

import 'offer.dart';

/// The lowest price in stock of a type at the end of a day, without delivery.
class const PricePoint({
  /// Midnight, UTC: a day of the calendar, not a moment.
  required final DateTime day,
  required final OfferType type,
  required final int cents,
}) extends Equatable {
  factory PricePoint.fromJson(Map<String, dynamic> json) => PricePoint(
    day: DateTime.parse('${json['day']}T00:00:00Z'),
    type: OfferType.fromCode(json['offer_type'] as String),
    cents: json['lowest_cents'] as int,
  );

  @override
  List<Object?> get props => [day, type, cents];
}

/// How the prices of one size moved.
class const PriceHistory(final List<PricePoint> points) extends Equatable {
  List<OfferType> get types => [
    for (final type in OfferType.values)
      if (points.any((point) => point.type == type)) type,
  ];

  DateTime get first =>
      points.map((point) => point.day).reduce((a, b) => a.isBefore(b) ? a : b);

  DateTime get last =>
      points.map((point) => point.day).reduce((a, b) => a.isAfter(b) ? a : b);

  /// Whether there is anything to compare.
  bool get isEnough => points.isNotEmpty && first != last;

  /// None [chosen]: every type.
  PriceHistory only(Set<OfferType> chosen) => PriceHistory([
    for (final point in points)
      if (chosen.isEmpty || chosen.contains(point.type)) point,
  ]);

  /// The line of [type], in as many parts as days without a price make it.
  List<List<PricePoint>> parts(OfferType type) {
    final parts = <List<PricePoint>>[];
    final line = points.where((point) => point.type == type).toList()
      ..sort((a, b) => a.day.compareTo(b.day));
    for (final point in line) {
      final joined =
          parts.isNotEmpty &&
          point.day.difference(parts.last.last.day).inDays == 1;
      if (joined) {
        parts.last.add(point);
      } else {
        parts.add([point]);
      }
    }
    return parts;
  }

  /// Null when there was no price that day.
  int? at(OfferType type, DateTime day) {
    for (final point in points) {
      if (point.type == type && point.day == day) return point.cents;
    }
    return null;
  }

  /// The scale: whole euros from below the lowest price to above the highest,
  /// in at most four steps.
  List<int> get ticks {
    final prices = points.map((point) => point.cents);
    final low = prices.reduce((a, b) => a < b ? a : b);
    final high = prices.reduce((a, b) => a > b ? a : b);
    for (var ten = 100; ; ten *= 10) {
      for (final step in [ten, 2 * ten, 5 * ten]) {
        var from = low ~/ step * step;
        var to = (high + step - 1) ~/ step * step;
        if (from == to) {
          to += step;
          if (from > 0) from -= step;
        }
        if (to - from <= 4 * step) {
          return [for (var at = from; at <= to; at += step) at];
        }
      }
    }
  }

  @override
  List<Object?> get props => [points];
}
