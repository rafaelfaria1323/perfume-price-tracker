import '../domain/device_push.dart';

class const BrowserPush() implements DevicePush {
  @override
  Future<PushStatus> status() async => .unsupported;

  @override
  Future<PushDevice> turnOn(String publicKey) =>
      throw UnsupportedError('no browser');

  @override
  Future<void> turnOff() async {}
}
