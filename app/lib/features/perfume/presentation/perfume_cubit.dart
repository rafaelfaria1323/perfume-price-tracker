import 'dart:async';

import 'package:bloc/bloc.dart';
import 'package:clock/clock.dart';
import 'package:equatable/equatable.dart';

import '../domain/offer.dart';
import '../domain/offer_ranking.dart';
import '../domain/perfume_repository.dart';
import '../domain/price_history.dart';

enum PerfumeStatus { loading, ready, missing, failed }

class const PerfumeState({
  final PerfumeStatus status = .loading,
  final PerfumeDetails? details,
  final bool refreshing = false,

  /// The refresh itself failed, for every shop.
  final bool refreshFailed = false,

  /// The shops whose prices are not up to date, and why.
  final Map<String, ShopStatus> notRefreshed = const {},

  /// The perfume this one turned out to be.
  final int? movedTo,
  final int? sizeMl,

  /// None: every type is shown.
  final Set<OfferType> chosen = const {},

  /// Of each size that was shown.
  final Map<int, PriceHistory> histories = const {},
}) extends Equatable {
  List<Offer> get visible =>
      rankOffers(details?.offers ?? const [], sizeMl: sizeMl, chosen: chosen);

  List<int> get sizes => sizesOf(details?.offers ?? const []);

  /// The size chosen, or the only one there is.
  int? get shownSize => sizeMl ?? (sizes.length == 1 ? sizes.single : null);

  /// Of [shownSize], once it is read.
  PriceHistory? get history => histories[shownSize]?.only(chosen);

  /// The cheapest of each type in the chosen size.
  List<Offer> get shelf =>
      cheapestOfEach(details?.offers ?? const [], sizeMl: sizeMl);

  /// Without the chosen types this size does not have: they could not be let
  /// go of.
  PerfumeState get tidy => copyWith(
    chosen: chosen.intersection({for (final offer in shelf) offer.type}),
  );

  /// How far the cheapest offer in stock is above the lowest price seen of its
  /// own type and size. Null when that is not known, or that type was only
  /// seen on one day: it would always be its own lowest.
  ({OfferType type, int cents})? get aboveLowest {
    final offer = visible.firstOrNull;
    if (offer == null || !offer.inStock || offer.sizeMl != shownSize) {
      return null;
    }
    if (!(history?.only({offer.type}).isEnough ?? false)) return null;
    for (final seen in details?.lowest ?? const <LowestPrice>[]) {
      if (seen.type != offer.type || seen.sizeMl != offer.sizeMl) continue;
      final cents = offer.priceCents - seen.cents;
      return cents < 0 ? null : (type: offer.type, cents: cents);
    }
    return null;
  }

  List<LowestPrice> get lowest =>
      lowestByType(details?.lowest ?? const [], sizeMl: sizeMl, chosen: chosen);

  PerfumeState copyWith({
    PerfumeDetails? details,
    bool? refreshing,
    bool? refreshFailed,
    Map<String, ShopStatus>? notRefreshed,
    int? movedTo,
    int? Function()? sizeMl,
    Set<OfferType>? chosen,
    Map<int, PriceHistory>? histories,
  }) => PerfumeState(
    status: status,
    details: details ?? this.details,
    refreshing: refreshing ?? this.refreshing,
    refreshFailed: refreshFailed ?? this.refreshFailed,
    notRefreshed: notRefreshed ?? this.notRefreshed,
    movedTo: movedTo ?? this.movedTo,
    sizeMl: sizeMl == null ? this.sizeMl : sizeMl(),
    chosen: chosen ?? this.chosen,
    histories: histories ?? this.histories,
  );

  @override
  List<Object?> get props => [
    status,
    details,
    refreshing,
    refreshFailed,
    notRefreshed,
    movedTo,
    sizeMl,
    chosen,
    histories,
  ];
}

/// One perfume: the saved prices at once, then the shops read again.
class PerfumeCubit extends Cubit<PerfumeState> {
  PerfumeCubit(this._repository, this._id) : super(const PerfumeState());

  final PerfumeRepository _repository;

  /// Null when the address does not hold a number.
  final int? _id;

  /// When the shops were last asked for.
  DateTime? _askedAt;

  Future<void> load() async {
    final id = _id;
    if (id == null) {
      emit(const PerfumeState(status: .missing));
      return;
    }
    emit(const PerfumeState());
    final PerfumeState opened;
    try {
      final details = await _repository.load(id);
      opened = PerfumeState(
        status: details == null ? .missing : .ready,
        details: details,
      );
    } on Object {
      if (!isClosed) emit(const PerfumeState(status: .failed));
      return;
    }
    if (isClosed) return;
    emit(opened);
    if (opened.status == .ready) {
      unawaited(_readHistory());
      await refresh();
    }
  }

  Future<void> refresh() async {
    final id = _id;
    if (id == null || state.refreshing) return;
    _askedAt = clock.now();
    emit(
      state.copyWith(refreshing: true, refreshFailed: false, notRefreshed: {}),
    );
    Refresh? answer;
    try {
      answer = await _repository.refresh(id);
    } on Object {
      // Only the answer may be lost: what was saved is read all the same.
    }
    if (isClosed) return;
    if (answer != null && answer.perfume != id) {
      emit(state.copyWith(refreshing: false, movedTo: answer.perfume));
      return;
    }
    PerfumeState refreshed;
    try {
      final details = await _repository.load(id);
      if (isClosed) return;
      if (details == null) {
        emit(const PerfumeState(status: .missing));
        return;
      }
      refreshed = state.copyWith(
        details: details,
        refreshFailed: answer == null,
        notRefreshed: {
          for (final MapEntry(key: shop, value: status)
              in answer?.shops.entries ??
                  const <MapEntry<String, ShopStatus>>[])
            if (status != .fresh && status != .updated) shop: status,
        },
      );
    } on Object {
      if (isClosed) return;
      refreshed = state.copyWith(refreshFailed: true);
    }
    emit(
      refreshed
          .copyWith(
            refreshing: false,
            // A size no longer on offer would leave nothing to show.
            sizeMl: refreshed.sizes.contains(refreshed.sizeMl)
                ? null
                : () => null,
            // The other sizes are read again when they are chosen.
            histories: {
              if (refreshed.histories[refreshed.shownSize] case final shown?)
                refreshed.shownSize!: shown,
            },
          )
          .tidy,
    );
    await _readHistory();
  }

  /// Back on a page left open. The shops are only read for prices checked six
  /// hours ago or more; one that cannot be read is not asked for more than
  /// once an hour.
  Future<void> refreshIfOld() async {
    final asked = _askedAt;
    if (state.status != .ready || asked == null) return;
    final now = clock.now();
    if (now.difference(asked) < const Duration(hours: 1)) return;
    var oldest = asked;
    for (final offer in state.details?.offers ?? const <Offer>[]) {
      if (offer.checkedAt.isBefore(oldest)) oldest = offer.checkedAt;
    }
    if (now.difference(oldest) >= const Duration(hours: 6)) await refresh();
  }

  void selectSize(int? sizeMl) {
    emit(state.copyWith(sizeMl: () => sizeMl).tidy);
    if (!state.histories.containsKey(state.shownSize)) {
      unawaited(_readHistory());
    }
  }

  /// Without it the page only lacks its chart.
  Future<void> _readHistory() async {
    final (id, size) = (_id, state.shownSize);
    if (id == null || size == null) return;
    try {
      final history = PriceHistory(await _repository.history(id, size));
      if (isClosed) return;
      emit(state.copyWith(histories: {...state.histories, size: history}));
    } on Object {
      // Read again with the next refresh.
    }
  }

  void toggleType(OfferType type) => emit(
    state.copyWith(
      chosen: state.chosen.contains(type)
          ? state.chosen.difference({type})
          : {...state.chosen, type},
    ),
  );
}
