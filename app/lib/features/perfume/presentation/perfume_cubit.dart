import 'package:bloc/bloc.dart';
import 'package:equatable/equatable.dart';

import '../domain/offer.dart';
import '../domain/offer_ranking.dart';
import '../domain/perfume_repository.dart';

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
  final Set<OfferType> hidden = const {},
}) extends Equatable {
  List<Offer> get visible =>
      rankOffers(details?.offers ?? const [], sizeMl: sizeMl, hidden: hidden);

  List<int> get sizes => sizesOf(details?.offers ?? const []);

  /// The types on offer, in one fixed order.
  List<OfferType> get types => [
    for (final type in OfferType.values)
      if (details?.offers.any((offer) => offer.type == type) ?? false) type,
  ];

  List<LowestPrice> get lowest =>
      lowestByType(details?.lowest ?? const [], sizeMl: sizeMl, hidden: hidden);

  PerfumeState copyWith({
    PerfumeDetails? details,
    bool? refreshing,
    bool? refreshFailed,
    Map<String, ShopStatus>? notRefreshed,
    int? movedTo,
    int? Function()? sizeMl,
    Set<OfferType>? hidden,
  }) => PerfumeState(
    status: status,
    details: details ?? this.details,
    refreshing: refreshing ?? this.refreshing,
    refreshFailed: refreshFailed ?? this.refreshFailed,
    notRefreshed: notRefreshed ?? this.notRefreshed,
    movedTo: movedTo ?? this.movedTo,
    sizeMl: sizeMl == null ? this.sizeMl : sizeMl(),
    hidden: hidden ?? this.hidden,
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
    hidden,
  ];
}

/// One perfume: the saved prices at once, then the shops read again.
class PerfumeCubit extends Cubit<PerfumeState> {
  PerfumeCubit(this._repository, this._id) : super(const PerfumeState());

  final PerfumeRepository _repository;

  /// Null when the address does not hold a number.
  final int? _id;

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
    if (opened.status == .ready) await refresh();
  }

  Future<void> refresh() async {
    final id = _id;
    if (id == null || state.refreshing) return;
    emit(
      state.copyWith(refreshing: true, refreshFailed: false, notRefreshed: {}),
    );
    PerfumeState refreshed;
    try {
      final answer = await _repository.refresh(id);
      if (isClosed) return;
      if (answer.perfume != id) {
        emit(state.copyWith(refreshing: false, movedTo: answer.perfume));
        return;
      }
      final details = await _repository.load(id);
      refreshed = state.copyWith(
        details: details,
        notRefreshed: {
          for (final MapEntry(key: shop, value: status) in answer.shops.entries)
            if (status != .fresh && status != .updated) shop: status,
        },
      );
    } on Object {
      if (isClosed) return;
      refreshed = state.copyWith(refreshFailed: true);
    }
    if (isClosed) return;
    emit(
      refreshed.copyWith(
        refreshing: false,
        // A size no longer on offer would leave nothing to show.
        sizeMl: refreshed.sizes.contains(refreshed.sizeMl) ? null : () => null,
      ),
    );
  }

  void selectSize(int? sizeMl) => emit(state.copyWith(sizeMl: () => sizeMl));

  void toggleType(OfferType type) => emit(
    state.copyWith(
      hidden: state.hidden.contains(type)
          ? state.hidden.difference({type})
          : {...state.hidden, type},
    ),
  );
}
