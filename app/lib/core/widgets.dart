import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'strings.dart';
import 'theme.dart';

/// Keeps the page readable on a wide screen.
class const PageWidth({
  super.key,
  required final Widget child,
  final EdgeInsets padding = const EdgeInsets.symmetric(horizontal: 20),
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Center(
    heightFactor: 1,
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 640),
      child: Padding(padding: padding, child: child),
    ),
  );
}

/// The liquid: the coloured top of every page.
class const JuiceBand({super.key, required final Widget child})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => ColoredBox(
    color: AppColors.juice,
    child: SafeArea(
      bottom: false,
      child: PageWidth(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
        child: child,
      ),
    ),
  );
}

/// The top of a page under the search: the way back and its name.
class const PageHeader(final String title, {super.key})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => JuiceBand(
    child: Column(
      crossAxisAlignment: .stretch,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: BackArrow(context.strings.back, to: '/'),
        ),
        Semantics(
          header: true,
          child: Text(title, style: Theme.of(context).textTheme.titleLarge),
        ),
      ],
    ),
  );
}

class const BackArrow(final String name, {super.key, required final String to})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: name,
    padding: EdgeInsets.zero,
    alignment: Alignment.centerLeft,
    icon: const Icon(Icons.arrow_back),
    onPressed: () => context.go(to),
  );
}

/// Calls [onShow] when its page is shown, also on the way back to it and when
/// the app comes back to the front.
class const OnShow({
  super.key,
  required final VoidCallback onShow,
  required final Widget child,
}) extends StatefulWidget {
  @override
  State<OnShow> createState() => _OnShowState();
}

class _OnShowState extends State<OnShow> {
  bool _shown = false;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onResume: () {
        if (_shown) widget.onShow();
      },
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final shown = ModalRoute.isCurrentOf(context) ?? true;
    if (shown && !_shown) {
      // Not while the page is being built.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) widget.onShow();
      });
    }
    _shown = shown;
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// White paper with one thin line inside its edge.
class const PaperLabel({super.key, required final Widget child})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Material(
    color: AppColors.label,
    shape: labelShape,
    child: Padding(
      padding: const EdgeInsets.all(6),
      child: DecoratedBox(
        decoration: BoxDecoration(border: Border.all(color: AppColors.ink)),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
          child: child,
        ),
      ),
    ),
  );
}

/// What happened, and what can be done about it.
class const PageMessage({
  super.key,
  required final String text,
  final String? help,
  final String? action,
  final VoidCallback? onAction,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context).textTheme;
    return PageWidth(
      padding: const EdgeInsets.fromLTRB(20, 28, 20, 28),
      child: Column(
        crossAxisAlignment: .stretch,
        children: [
          Text(text, style: theme.bodyLarge),
          if (help case final help?) ...[
            const SizedBox(height: 4),
            Text(help, style: theme.bodySmall),
          ],
          if (action case final action?) ...[
            const SizedBox(height: 16),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(onPressed: onAction, child: Text(action)),
            ),
          ],
        ],
      ),
    );
  }
}

/// A small label: this is not a normal bottle.
class const TypeTag(final String name, {super.key}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: AppColors.label,
      border: Border.all(color: AppColors.ink),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
      child: Text(name, style: Theme.of(context).textTheme.labelLarge),
    ),
  );
}

/// Builds again every minute and when the app comes back to the front, for
/// texts that say how long ago something was.
class const EveryMinute({
  super.key,
  required final WidgetBuilder builder,
  final VoidCallback? onResume,
}) extends StatefulWidget {
  @override
  State<EveryMinute> createState() => _EveryMinuteState();
}

class _EveryMinuteState extends State<EveryMinute> {
  late final Timer _timer;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(minutes: 1), (_) => setState(() {}));
    _lifecycle = AppLifecycleListener(
      onResume: () {
        setState(() {});
        widget.onResume?.call();
      },
    );
  }

  @override
  void dispose() {
    _timer.cancel();
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.builder(context);
}

/// "Eau de Parfum para mulher".
String perfumeKind(
  AppLocalizations strings,
  String concentration,
  String gender,
) => switch (gender) {
  'm' => '$concentration ${strings.forMen}',
  'w' => '$concentration ${strings.forWomen}',
  _ => concentration,
};
