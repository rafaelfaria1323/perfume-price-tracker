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
