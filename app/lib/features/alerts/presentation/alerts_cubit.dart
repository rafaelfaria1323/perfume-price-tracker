import 'package:bloc/bloc.dart';
import 'package:equatable/equatable.dart';

import '../../../core/app_language.dart';
import '../domain/alerts_repository.dart';
import '../domain/device_push.dart';

enum AlertsStatus { loading, ready, failed }

enum PushTest {
  none,
  sending,
  sent,

  /// This device gets none any more: they must be turned off and on again.
  lost,
  failed,
}

class const AlertsState({
  final AlertsStatus status = .loading,
  final List<PriceAlert> alerts = const [],

  /// Null until the browser has said.
  final PushStatus? push,

  /// Notifications are being turned on or off.
  final bool pushBusy = false,

  /// That did not work.
  final bool pushFailed = false,

  /// A notification sent to try them out.
  final PushTest test = .none,
}) extends Equatable {
  int get unread => alerts.where((alert) => !alert.read).length;

  AlertsState copyWith({
    AlertsStatus? status,
    List<PriceAlert>? alerts,
    PushStatus? push,
    bool? pushBusy,
    bool? pushFailed,
    PushTest? test,
  }) => AlertsState(
    status: status ?? this.status,
    alerts: alerts ?? this.alerts,
    push: push ?? this.push,
    pushBusy: pushBusy ?? this.pushBusy,
    pushFailed: pushFailed ?? this.pushFailed,
    test: test ?? this.test,
  );

  @override
  List<Object?> get props => [status, alerts, push, pushBusy, pushFailed, test];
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

  /// Goes up when who is signed in leaves.
  int _account = 0;

  /// Goes up when the result of a test is no longer wanted.
  int _test = 0;

  /// Goes up when notifications are turned off.
  int _off = 0;

  /// The last saving of this device, however it ended.
  Future<void>? _saving;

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
    await _push.allow();
    try {
      await _save();
    } on Object {
      // On in the browser and unknown to the server would never ring.
      if (await _push.status() == .on) await _push.turnOff();
      rethrow;
    }
  });

  Future<void> turnOff() => _change(() async {
    _off++;
    // Ending after this, it would turn them on again.
    await _saving?.timeout(const Duration(seconds: 5), onTimeout: () {});
    final endpoint = _endpoint ?? await _push.endpoint();
    await _push.turnOff();
    _endpoint = null;
    // Were this to fail, the push service says it is gone at the next alert.
    if (endpoint != null) await _repository.removeDevice(endpoint);
  });

  /// Sends a notification to this device, to see whether alerts would arrive.
  Future<void> test() async {
    if (state.test == .sending || state.pushBusy) return;
    final mine = ++_test;
    emit(state.copyWith(test: .sending));
    PushTest result;
    try {
      await _saving;
      if (mine != _test) return;
      // Saving it at the start may have failed.
      if (_endpoint == null) await _save();
      if (mine != _test) return;
      result = await _repository.testDevice(_endpoint!) ? .sent : .lost;
    } on Object {
      result = .failed;
    }
    if (isClosed || mine != _test) return;
    emit(state.copyWith(test: result));
  }

  /// Its result was seen.
  void forgetTest() {
    if (isClosed || state.test == .none) return;
    _test++;
    emit(state.copyWith(test: .none));
  }

  /// The notifications speak the app's language.
  Future<void> languageChanged() async {
    if (_endpoint != null) await _saveAgain();
  }

  /// Before signing out: who left gets no more notifications here. The
  /// browser keeps them on, for whoever signs in next.
  Future<void> leaving() async {
    try {
      await _forget().timeout(const Duration(seconds: 5));
    } on Object {
      // Signing out comes first.
    }
  }

  Future<void> _forget() async {
    final account = _account;
    await _saving;
    // It took too long, and someone else is signed in by now.
    if (account != _account) return;
    // An earlier start may have saved it, and this one not.
    final endpoint = _endpoint ?? await _push.endpoint();
    _endpoint = null;
    if (endpoint != null) await _repository.removeDevice(endpoint);
  }

  /// Signed out.
  void clear() {
    _reading++;
    _account++;
    _test++;
    _endpoint = null;
    emit(const AlertsState());
  }

  Future<void> _save() {
    final done = _saveDevice();
    _saving = done.then((_) {}, onError: (Object _) {});
    return done;
  }

  Future<void> _saveDevice() async {
    final (account, off) = (_account, _off);
    final key = await _repository.pushKey();
    if (off != _off) return;
    final device = await _push.turnOn(key);
    await _repository.saveDevice(device, _language().code);
    // For who has left: whoever is next saves it as theirs.
    if (account == _account) _endpoint = device.endpoint;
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
    _test++;
    emit(state.copyWith(pushBusy: true, pushFailed: false, test: .none));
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
