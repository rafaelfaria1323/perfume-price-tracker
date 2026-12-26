import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/app_nav.dart';
import '../../../core/bottle.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../perfume/presentation/offer_text.dart';
import '../../perfume/presentation/perfume_row.dart';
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
      bottomNavigationBar: const AppNav(.alerts),
      body: OnShow(
        onShow: () => unawaited(_show()),
        child: SafeArea(
          child: BlocBuilder<AlertsCubit, AlertsState>(
            builder: (context, state) => ListView(
              padding: const EdgeInsets.only(bottom: 24),
              children: [
                PageTitle(
                  strings.alerts,
                  note: state.alerts.isEmpty
                      ? null
                      : strings.withoutDeliveryAll,
                ),
                _Notifications(state),
                const SizedBox(height: 14),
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
                      drawing: const BottleDrawing(
                        liquid: AppColors.empty,
                        width: 84,
                      ),
                      text: strings.alertsEmpty,
                      help: strings.alertsEmptyHelp,
                    ),
                  ],
                  AlertsState(:final alerts) => [
                    for (final alert in alerts)
                      _AlertRow(
                        alert,
                        isNew: !alert.read || _new.contains(alert.id),
                      ),
                  ],
                },
              ],
            ),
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
    return PageCard(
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
              spacing: 24,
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
    );
  }
}

class const _AlertRow(final PriceAlert alert, {required final bool isNew})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    return PerfumeRow(
      brand: alert.brand,
      name: alert.name,
      concentration: alert.concentration,
      gender: alert.gender,
      family: alert.family,
      type: alert.type,
      cents: alert.priceCents,
      onTap: () => context.go('/alerts/perfume/${alert.perfumeId}'),
      lines: [
        TaggedText(
          tags: offerTags(strings, alert.type, preOrder: alert.preOrder),
          text: strings.atShop(
            sizeAndType(strings, alert.type, alert.sizeMl),
            alert.shopName,
          ),
        ),
        TaggedText(
          tags: [
            if (isNew) NewsTag(strings.alertNew, color: AppColors.warning),
          ],
          text: strings.alertOn(Formatters.date(alert.createdAt)),
        ),
      ],
    );
  }
}
