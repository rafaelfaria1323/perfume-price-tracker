import 'dart:convert';
import 'dart:js_interop';

import '../domain/device_push.dart';

@JS('pricePush.status')
external JSPromise<JSString> _status();

@JS('pricePush.allow')
external JSPromise<JSAny?> _allow();

@JS('pricePush.endpoint')
external JSPromise<JSString?> _endpoint();

@JS('pricePush.turnOn')
external JSPromise<JSString> _turnOn(JSString publicKey);

@JS('pricePush.turnOff')
external JSPromise<JSAny?> _turnOff();

class const BrowserPush() implements DevicePush {
  @override
  Future<PushStatus> status() async {
    final status = (await _status().toDart).toDart;
    return PushStatus.values.asNameMap()[status] ?? .unsupported;
  }

  @override
  Future<String?> endpoint() async => (await _endpoint().toDart)?.toDart;

  @override
  Future<void> allow() async {
    await _allow().toDart;
  }

  @override
  Future<PushDevice> turnOn(String publicKey) async {
    final answer = (await _turnOn(publicKey.toJS).toDart).toDart;
    final device = jsonDecode(answer) as Map<String, dynamic>;
    final keys = device['keys'] as Map<String, dynamic>;
    return (
      endpoint: device['endpoint'] as String,
      p256dh: keys['p256dh'] as String,
      auth: keys['auth'] as String,
      app: Uri.base.origin,
    );
  }

  @override
  Future<void> turnOff() async {
    await _turnOff().toDart;
  }
}
