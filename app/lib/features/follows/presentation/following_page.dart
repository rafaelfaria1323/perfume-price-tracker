import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/app_language.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/widgets.dart';
import '../../perfume/domain/offer.dart';
import '../../perfume/presentation/offer_text.dart';
import '../../perfume/presentation/perfume_row.dart';
import '../../search/domain/search_repository.dart';
import '../domain/follow.dart';
import 'follows_cubit.dart';

/// The followed perfumes, with their lowest price and target.
class const FollowingPage({super.key}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final cubit = context.read<FollowsCubit>();
    return Scaffold(
      body: OnShow(
        onShow: () => unawaited(cubit.load()),
        child: EveryMinute(
          builder: (context) => BlocBuilder<FollowsCubit, FollowsState>(
            builder: (context, state) => ListView(
              padding: EdgeInsets.only(
                bottom: 32 + MediaQuery.paddingOf(context).bottom,
              ),
              children: [
                PageHeader(strings.following),
                ...switch (state) {
                  FollowsState(status: .loading) => const [
                    LinearProgressIndicator(),
                  ],
                  FollowsState(status: .failed) => [
                    PageMessage(
                      text: strings.followingFailed,
                      action: strings.retry,
                      onAction: () => unawaited(cubit.load()),
                    ),
                  ],
                  FollowsState(follows: []) => [
                    PageMessage(
                      text: strings.followingEmpty,
                      help: strings.followingEmptyHelp,
                    ),
                  ],
                  FollowsState(:final follows) => [
                    for (final (index, follow) in follows.indexed) ...[
                      if (index > 0) const Divider(),
                      _row(context, follow),
                    ],
                  ],
                },
              ],
            ),
          ),
        ),
      ),
    );
  }

  static Widget _row(BuildContext context, Follow follow) {
    final text = Theme.of(context).textTheme;
    return PerfumeRow(
      perfume: PerfumeSummary(
        id: follow.perfumeId,
        brand: follow.brand,
        name: follow.name,
        concentration: follow.concentration,
        gender: follow.gender,
        lowest: follow.lowest,
      ),
      noPrice: context.strings.followNoPrice,
      note: Text(
        followText(context.strings, context.language, follow),
        style: follow.reached ? text.labelLarge : text.bodyMedium,
      ),
      onTap: () => context.go('/following/perfume/${follow.perfumeId}'),
    );
  }
}

/// "Alvo: 70,00 €, 80 ml, Tester": the target, and what it is for when that is
/// not everything.
String followText(
  AppLocalizations strings,
  AppLanguage language,
  Follow follow,
) {
  final FollowChoice(:targetCents, :sizeMl, :types) = follow.choice;
  final price = targetCents == null
      ? null
      : Formatters.price(targetCents, language);
  return [
    if (price == null)
      strings.noTarget
    else if (follow.reached)
      strings.targetReached(price)
    else
      strings.targetIs(price),
    if (sizeMl != null) strings.size('$sizeMl'),
    if (types.length < OfferType.values.length)
      for (final type in OfferType.values)
        if (types.contains(type)) typeName(strings, type),
  ].join(', ');
}
