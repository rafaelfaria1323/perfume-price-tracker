/// Whether this device can show notifications, and whether it does.
enum PushStatus {
  /// The browser has none.
  unsupported,

  /// On an iPhone only the app on the home screen has them.
  needsHomeScreen,

  /// Blocked for this app in the browser's or the phone's settings.
  denied,
  off,
  on,
}

/// What the server needs to write to this device; [app] is where a tap leads.
typedef PushDevice = ({
  String endpoint,
  String p256dh,
  String auth,
  String app,
});

abstract interface class DevicePush {
  Future<PushStatus> status();

  /// Asks for permission the first time, so only straight from a tap: a
  /// browser may refuse after waiting for anything else. Fails without it.
  Future<void> allow();

  /// Once allowed. On a device that is on already: its address, renewed for
  /// another key.
  Future<PushDevice> turnOn(String publicKey);

  /// Null when it is off.
  Future<String?> endpoint();

  Future<void> turnOff();
}
