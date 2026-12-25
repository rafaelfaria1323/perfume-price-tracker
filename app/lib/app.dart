import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'core/app_language.dart';
import 'core/language_cubit.dart';
import 'core/router.dart';
import 'core/strings.dart';
import 'core/theme.dart';
import 'features/alerts/domain/alerts_repository.dart';
import 'features/alerts/domain/device_push.dart';
import 'features/alerts/presentation/alerts_cubit.dart';
import 'features/auth/domain/auth_repository.dart';
import 'features/follows/domain/follows_repository.dart';
import 'features/follows/presentation/follows_cubit.dart';
import 'features/perfume/domain/perfume_repository.dart';
import 'features/search/domain/search_repository.dart';

/// The app over what it needs, so that tests can give it something else.
class const App({
  super.key,
  required final AuthRepository auth,
  required final SearchRepository search,
  required final PerfumeRepository perfumes,
  required final FollowsRepository follows,
  required final AlertsRepository alerts,
  required final DevicePush push,
  required final LanguageCubit language,
  final String initialLocation = '/',
}) extends StatefulWidget {
  @override
  State<App> createState() => _AppState();
}

class _AppState extends State<App> {
  final _session = ValueNotifier(false);
  late final StreamSubscription<bool> _changes;
  late final GoRouter _router;
  late final _follows = FollowsCubit(widget.follows);
  late final _alerts = AlertsCubit(
    widget.alerts,
    widget.push,
    () => widget.language.state,
  );
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _session.value = widget.auth.signedIn;
    _session.addListener(_sessionChanged);
    _changes = widget.auth.changes.listen(
      (signedIn) => _session.value = signedIn,
      // A session that could not be renewed: the next request says so.
      onError: (Object _) {},
    );
    _router = createRouter(
      session: _session,
      auth: widget.auth,
      search: widget.search,
      perfumes: widget.perfumes,
      initialLocation: widget.initialLocation,
    );
    // The morning's alerts, in an app left open.
    _lifecycle = AppLifecycleListener(onResume: _load);
    _load();
  }

  void _sessionChanged() {
    if (_session.value) return _load();
    _follows.clear();
    _alerts.clear();
  }

  void _load() {
    if (!_session.value) return;
    unawaited(_follows.load());
    unawaited(_alerts.load());
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    unawaited(_changes.cancel());
    unawaited(_follows.close());
    unawaited(_alerts.close());
    _router.dispose();
    _session.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: widget.language),
      BlocProvider.value(value: _follows),
      BlocProvider.value(value: _alerts),
    ],
    child: BlocConsumer<LanguageCubit, AppLanguage>(
      listener: (_, _) => unawaited(_alerts.languageChanged()),
      builder: (context, language) => MaterialApp.router(
        onGenerateTitle: (context) => context.strings.appName,
        locale: switch (language) {
          .portuguese => const Locale('pt', 'PT'),
          .english => const Locale('en', 'GB'),
        },
        supportedLocales: appLocales,
        localizationsDelegates: appLocalizationsDelegates,
        theme: AppTheme.light,
        color: AppColors.juice,
        debugShowCheckedModeBanner: false,
        routerConfig: _router,
      ),
    ),
  );
}
