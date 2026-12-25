/// Notifications through the browser (web/push.js); none elsewhere, as in the
/// tests.
library;

export 'browser_push_stub.dart'
    if (dart.library.js_interop) 'browser_push_web.dart';
