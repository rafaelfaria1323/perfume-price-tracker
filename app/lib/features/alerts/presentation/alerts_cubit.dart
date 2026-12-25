import 'package:bloc/bloc.dart';
import 'package:equatable/equatable.dart';

import '../../../core/app_language.dart';
import '../domain/alerts_repository.dart';
import '../domain/device_push.dart';

enum AlertsStatus { loading, ready, failed }

class const AlertsState({
  final AlertsStatus status = .loading,
  final List<PriceAlert> alerts = const [],

  /// Null until the browser has said.
  final PushStatus? push,

  /// Notifications are being turned on or off.
  final bool pushBusy = false,

  /// That did not work.
  final bool pushFailed = false,
}) extends Equatable {
  int get unread => alerts.where((alert) => !alert.read).length;

  AlertsState copyWith({
    AlertsStatus? status,
    List<PriceAlert>? alerts,
    PushStatus? push,
    bool? pushBusy,
    bool? pushFailed,
  }) => AlertsState(
    status: status ?? this.status,
    alerts: alerts ?? this.alerts,
    push: push ?? this.push,
    pushBusy: pushBusy ?? this.pushBusy,
    pushFailed: pushFailed ?? this.pushFailed,
  );

  @override
  List<Object?> get props => [status, alerts, push, pushBusy, pushFailed];
}

/// The account's alerts, for every page, and this device's notifications.
class AlertsCubit extends Cubit<AlertsState> {
  AlertsCubit(this._repository, this._push, this._language)
    : super(const AlertsState());

  final AlertsRepository _repository;
  final DevicePush _push;
  final AppLanguage Function() _language;

  /// Goes up when what is being read is no longer wanted.
  int _reading = 0;

  /// Where this device's notifications go to, once it is saved.
  String? _endpoint;

  /// Earlier alerts stay until there are new ones.
  Future<void> load() async {
    final reading = ++_reading;
    if (state.status == .failed) emit(state.copyWith(status: .loading));
    List<PriceAlert>? alerts;
    try {
      alerts = await _repository.load();
    } on Object {
      // Below: failed, unless there are earlier ones.
    }
    if (isClosed || reading != _reading) return;
    emit(
      state.copyWith(
        status: alerts != null || state.status == .ready ? .ready : .failed,
        alerts: alerts,
      ),
    );
    if (state.pushBusy) return;
    final push = await _push.status();
    if (isClosed || reading != _reading) return;
    emit(state.copyWith(push: push));
    if (push == .on && _endpoint == null) await _saveAgain();
  }

  Future<void> markRead() async {
    final ids = [
      for (final alert in state.alerts)
        if (!alert.read) alert.id,
    ];
    if (ids.isEmpty) return;
    try {
      await _repository.markRead(ids);
    } on Object {
      // Still new the next time.
      return;
    }
    if (isClosed) return;
    emit(
      state.copyWith(
        alerts: [
          for (final alert in state.alerts)
            ids.contains(alert.id) ? alert.asRead : alert,
        ],
      ),
    );
  }

  /// Straight from a tap: the browser asks for permission.
  Future<void> turnOn() => _change(() async {
    try {
      await _save();
    } on Object {
      // On in the browser and unknown to the server would never ring.
      if (await _push.status() == .on) await _push.turnOff();
      rethrow;
    }
  });

  Future<void> turnOff() => _change(() async {
    await _push.turnOff();
    // Were this to fail, the push service says it is gone at the next alert.
    if (_endpoint case final endpoint?) {
      _endpoint = null;
      await _repository.removeDevice(endpoint);
    }
  });

  /// The notifications speak the app's language.
  Future<void> languageChanged() async {
    if (_endpoint != null) await _saveAgain();
  }

  /// Before signing out: who left gets no more notifications here. The
  /// browser keeps them on, for whoever signs in next.
  Future<void> leaving() async {
    final endpoint = _endpoint;
    if (endpoint == null) return;
    _endpoint = null;
    try {
      await _repository
          .removeDevice(endpoint)
          .timeout(const Duration(seconds: 5));
    } on Object {
      // Signing out comes first.
    }
  }

  /// Signed out.
  void clear() {
    _reading++;
    _endpoint = null;
    emit(const AlertsState());
  }

  Future<void> _save() async {
    final device = await _push.turnOn(await _repository.pushKey());
    await _repository.saveDevice(device, _language().code);
    _endpoint = device.endpoint;
  }

  Future<void> _saveAgain() async {
    try {
      await _save();
    } on Object {
      // Tried again at the next start.
    }
  }

  Future<void> _change(Future<void> Function() change) async {
    if (state.pushBusy) return;
    final reading = _reading;
    emit(state.copyWith(pushBusy: true, pushFailed: false));
    var failed = false;
    try {
      await change();
    } on Object {
      failed = true;
    }
    final push = await _push.status();
    if (isClosed) return;
    if (state.pushBusy || reading == _reading) {
      emit(state.copyWith(push: push, pushBusy: false, pushFailed: failed));
    }
  }
}
