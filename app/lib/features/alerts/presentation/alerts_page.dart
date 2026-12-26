import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../perfume/domain/perfume.dart';
import '../../perfume/presentation/offer_text.dart';
import '../domain/alerts_repository.dart';
import 'alerts_cubit.dart';

/// The prices that reached a target, and this device's notifications.
class const AlertsPage({super.key}) extends StatefulWidget {
  @override
  State<AlertsPage> createState() => _AlertsPageState();
}

class _AlertsPageState extends State<AlertsPage> {
  /// Those that were new when this page showed them stay marked until it is
  /// left.
  final _new = <int>{};
  late final AlertsCubit _cubit;

  @override
  void initState() {
    super.initState();
    _cubit = context.read();
  }

  @override
  void dispose() {
    _cubit.forgetTest();
    super.dispose();
  }

  Future<void> _show() async {
    await _cubit.load();
    if (!mounted) return;
    setState(
      () => _new.addAll([
        for (final alert in _cubit.state.alerts)
          if (!alert.read) alert.id,
      ]),
    );
    await _cubit.markRead();
  }

  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    return Scaffold(
      body: OnShow(
        onShow: () => unawaited(_show()),
        child: BlocBuilder<AlertsCubit, AlertsState>(
          builder: (context, state) => ListView(
            padding: EdgeInsets.only(
              bottom: 32 + MediaQuery.paddingOf(context).bottom,
            ),
            children: [
              PageHeader(strings.alerts),
              _Notifications(state),
              ...switch (state) {
                AlertsState(status: .loading) => const [
                  LinearProgressIndicator(),
                ],
                AlertsState(status: .failed) => [
                  PageMessage(
                    text: strings.alertsFailed,
                    action: strings.retry,
                    onAction: () => unawaited(_show()),
                  ),
                ],
                AlertsState(alerts: []) => [
                  PageMessage(
                    text: strings.alertsEmpty,
                    help: strings.alertsEmptyHelp,
                  ),
                ],
                AlertsState(:final alerts) => [
                  for (final alert in alerts) ...[
                    _AlertRow(
                      alert,
                      isNew: !alert.read || _new.contains(alert.id),
                    ),
                    const Divider(),
                  ],
                ],
              },
            ],
          ),
        ),
      ),
    );
  }
}

class const _Notifications(final AlertsState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final push = state.push;
    if (push == null) return const SizedBox.shrink();
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final cubit = context.read<AlertsCubit>();
    final tested = switch (state.test) {
      .none || .sending => null,
      .sent => strings.pushTestSent,
      .lost => strings.pushTestLost,
      .failed => strings.pushTestFailed,
    };
    return Column(
      crossAxisAlignment: .stretch,
      children: [
        PageWidth(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              // Not beside the news that they no longer arrive.
              if (push != .on || state.test != .lost)
                Text(switch (push) {
                  .on => strings.pushOn,
                  .off => strings.pushOff,
                  .denied => strings.pushDenied,
                  .needsHomeScreen => strings.pushNeedsHomeScreen,
                  .unsupported => strings.pushUnsupported,
                }, style: text.bodyMedium),
              if (state.pushFailed)
                Semantics(
                  liveRegion: true,
                  child: Text(
                    strings.pushFailed,
                    style: text.bodyMedium!.copyWith(color: AppColors.warning),
                  ),
                ),
              if (push == .off) ...[
                const SizedBox(height: 10),
                Align(
                  alignment: Alignment.centerLeft,
                  child: FilledButton(
                    onPressed: state.pushBusy ? null : cubit.turnOn,
                    child: Text(strings.pushTurnOn),
                  ),
                ),
              ],
              if (push == .on) ...[
                Wrap(
                  spacing: 8,
                  children: [
                    TextButton(
                      onPressed: state.pushBusy || state.test == .sending
                          ? null
                          : cubit.test,
                      child: Text(strings.pushTest),
                    ),
                    TextButton(
                      onPressed: state.pushBusy ? null : cubit.turnOff,
                      child: Text(strings.pushTurnOff),
                    ),
                  ],
                ),
                if (tested != null)
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      tested,
                      style: state.test == .sent
                          ? text.bodyMedium
                          : text.bodyMedium!.copyWith(color: AppColors.warning),
                    ),
                  ),
              ],
            ],
          ),
        ),
        const Divider(),
      ],
    );
  }
}

class const _AlertRow(final PriceAlert alert, {required final bool isNew})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    return Material(
      color: isNew ? AppColors.paleJuice : Colors.transparent,
      child: InkWell(
        onTap: () => context.go('/alerts/perfume/${alert.perfumeId}'),
        child: PageWidth(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Text(
                [?alert.brand, alert.name].join(' '),
                style: text.titleSmall,
              ),
              Text(
                perfumeKind(
                  strings,
                  concentrationName(alert.concentration),
                  alert.gender,
                ),
                style: text.bodySmall,
              ),
              const SizedBox(height: 2),
              Wrap(
                spacing: 10,
                runSpacing: 4,
                crossAxisAlignment: .center,
                children: [
                  Text(
                    Formatters.price(alert.totalCents, context.language),
                    style: text.titleMedium,
                  ),
                  if (alert.type != .bottle)
                    TypeTag(typeName(strings, alert.type)),
                  if (alert.preOrder) TypeTag(strings.preOrder),
                  if (isNew) Text(strings.alertNew, style: text.labelLarge),
                ],
              ),
              Text(
                strings.alertWhere(
                  sizeName(strings, alert.sizeMl),
                  alert.shopName,
                ),
                style: text.bodyMedium,
              ),
              if (!alert.deliveryKnown)
                Text(strings.deliveryUnknown, style: text.bodySmall),
              Text(
                strings.alertOn(Formatters.date(alert.createdAt)),
                style: text.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
