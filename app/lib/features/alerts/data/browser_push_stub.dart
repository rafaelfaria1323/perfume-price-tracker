import '../domain/device_push.dart';

class const BrowserPush() implements DevicePush {
  @override
  Future<PushStatus> status() async => .unsupported;

  @override
  Future<String?> endpoint() async => null;

  @override
  Future<void> allow() => throw UnsupportedError('no browser');

  @override
  Future<PushDevice> turnOn(String publicKey) =>
      throw UnsupportedError('no browser');

  @override
  Future<void> turnOff() async {}
}
