import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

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

/// Large words grow less than the text: at 200 % they would fill the screen.
class const LargeWords(
  final String text, {
  super.key,
  required final TextStyle? style,

  /// How much they may grow.
  final double most = 1.6,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Text(
    text,
    style: style,
    textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: most),
  );
}

/// The top of a page: its name, and what holds for everything on it.
class const PageTitle(
  final String title, {
  super.key,
  final String? note,
  final Widget? menu,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return PageWidth(
      padding: EdgeInsets.fromLTRB(20, 14, menu == null ? 20 : 8, 10),
      child: Row(
        crossAxisAlignment: .start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: .start,
              children: [
                Semantics(
                  header: true,
                  child: LargeWords(title, style: text.headlineMedium),
                ),
                if (note case final note?) ...[
                  const SizedBox(height: 4),
                  Text(note, style: text.bodySmall),
                ],
              ],
            ),
          ),
          ?menu,
        ],
      ),
    );
  }
}

/// Something apart from the rest of the page.
class const PageCard({super.key, required final Widget child})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => PageWidth(
    padding: const EdgeInsets.fromLTRB(20, 14, 20, 0),
    child: DecoratedBox(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.all(Radius.circular(12)),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: SizedBox(width: double.infinity, child: child),
      ),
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

/// What happened, and what can be done about it.
class const PageMessage({
  super.key,
  required final String text,
  final String? help,
  final String? action,
  final VoidCallback? onAction,

  /// Over it: an empty bottle, where there is nothing yet.
  final Widget? drawing,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context).textTheme;
    return PageWidth(
      padding: const EdgeInsets.fromLTRB(28, 28, 28, 28),
      child: SizedBox(
        width: double.infinity,
        child: Column(
          children: [
            if (drawing case final drawing?) ...[
              drawing,
              const SizedBox(height: 22),
            ],
            Text(text, style: theme.titleLarge, textAlign: .center),
            if (help case final help?) ...[
              const SizedBox(height: 8),
              Text(
                help,
                style: theme.bodyMedium!.copyWith(color: AppColors.quietInk),
                textAlign: .center,
              ),
            ],
            if (action case final action?) ...[
              const SizedBox(height: 20),
              FilledButton(onPressed: onAction, child: Text(action)),
            ],
          ],
        ),
      ),
    );
  }
}

/// A small label: this is not a normal bottle.
class const TypeTag(final String name, {super.key}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: AppColors.page,
      border: Border.all(color: AppColors.ink, width: 1.5),
      borderRadius: const BorderRadius.all(Radius.circular(4)),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      child: Text(name, style: Theme.of(context).textTheme.labelMedium),
    ),
  );
}

/// A small label for news: a target that was reached, a new alert.
class const NewsTag(
  final String name, {
  super.key,
  final Color color = AppColors.ink,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: color,
      borderRadius: const BorderRadius.all(Radius.circular(4)),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      child: Text(
        name,
        style: Theme.of(context).textTheme.labelMedium!
            .copyWith(color: AppColors.page),
      ),
    ),
  );
}

/// Tags, and beside them the words they belong to.
class const TaggedText({
  super.key,
  final List<Widget> tags = const [],
  final String text = '',
  final TextStyle? style,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Padding(
    padding: tags.isEmpty
        ? EdgeInsets.zero
        : const EdgeInsets.symmetric(vertical: 2),
    child: Wrap(
      spacing: 6,
      runSpacing: 3,
      crossAxisAlignment: .center,
      children: [
        ...tags,
        if (text.isNotEmpty)
          Text(text, style: style ?? Theme.of(context).textTheme.bodySmall),
      ],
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
