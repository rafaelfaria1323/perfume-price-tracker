import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../follows/presentation/follow_button.dart';
import '../../follows/presentation/follows_cubit.dart';
import '../domain/offer.dart';
import '../domain/perfume.dart';
import 'offer_text.dart';
import 'perfume_cubit.dart';
import 'price_history_chart.dart';

/// Shop pages and Scento open in a new tab; nothing but https does.
Future<void> _open(String address) async {
  final uri = Uri.tryParse(address);
  if (uri == null || uri.scheme != 'https') return;
  await launchUrl(uri, webOnlyWindowName: '_blank');
}

/// Expects a [PerfumeCubit] above it. [under]: the page it was opened from,
/// '' for the search.
class const PerfumePage({super.key, final String under = ''})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final back = under.isEmpty ? strings.back : strings.goBack;
    final backTo = under.isEmpty ? '/' : under;
    return Scaffold(
      body: BlocConsumer<PerfumeCubit, PerfumeState>(
        listenWhen: (before, now) => before.movedTo != now.movedTo,
        // In place of this address, which leads nowhere from now on.
        listener: (context, state) {
          // Who followed this one follows the other now.
          unawaited(context.read<FollowsCubit>().load());
          Router.neglect(
            context,
            () => context.go('$under/perfume/${state.movedTo}'),
          );
        },
        builder: (context, state) => ListView(
          padding: EdgeInsets.only(
            bottom: 32 + MediaQuery.paddingOf(context).bottom,
          ),
          children: [
            JuiceBand(
              child: Column(
                crossAxisAlignment: .stretch,
                children: [
                  Row(
                    mainAxisAlignment: .spaceBetween,
                    children: [
                      BackArrow(back, to: backTo),
                      if (state.details case final details?)
                        FollowButton(
                          perfumeId: details.perfume.id,
                          sizes: state.sizes,
                          sizeMl: state.sizeMl,
                        ),
                    ],
                  ),
                  if (state.details case final details?)
                    _BottleLabel(details.perfume, state),
                ],
              ),
            ),
            ...switch (state.status) {
              .loading => const [LinearProgressIndicator()],
              .missing => [
                PageMessage(
                  text: strings.perfumeMissing,
                  action: back,
                  onAction: () => context.go(backTo),
                ),
              ],
              .failed => [
                PageMessage(
                  text: strings.perfumeFailed,
                  action: strings.retry,
                  onAction: () =>
                      unawaited(context.read<PerfumeCubit>().load()),
                ),
              ],
              .ready => [
                EveryMinute(
                  onResume: () =>
                      unawaited(context.read<PerfumeCubit>().refreshIfOld()),
                  builder: (context) => Column(
                    crossAxisAlignment: .stretch,
                    children: _ready(context, state),
                  ),
                ),
              ],
            },
          ],
        ),
      ),
    );
  }

  static List<Widget> _ready(BuildContext context, PerfumeState state) {
    final strings = context.strings;
    final offers = state.visible;
    final lowest = state.lowest;
    final notes = state.details?.perfume.notes;
    final nothing = state.details?.offers.isEmpty ?? true;
    return [
      _Choices(state),
      _Notices(state),
      if (offers.isNotEmpty) ...[
        _SectionTitle(strings.offers),
        for (final (index, offer) in offers.indexed) ...[
          if (index > 0) const Divider(),
          _OfferRow(
            offer,
            // Unknown delivery may make it the dearest.
            cheapest:
                index == 0 && offer.inStock && offer.deliveryCents != null,
          ),
        ],
      ] else if (!nothing)
        PageMessage(text: strings.noOffersShown)
      else if (!state.refreshing &&
          !state.refreshFailed &&
          state.notRefreshed.isEmpty)
        PageMessage(text: strings.noOffers),
      if (!nothing) _History(state),
      if (lowest.isNotEmpty) _LowestSeen(lowest),
      if (notes != null && !notes.isEmpty) _Notes(notes),
    ];
  }
}

/// The perfume as its bottle names it. The size is the chosen one, or all
/// there are.
class const _BottleLabel(final Perfume perfume, final PerfumeState state)
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final sizes = switch (state.sizeMl) {
      final size? => [size],
      null => state.sizes,
    };
    final size = sizes.isEmpty ? '' : strings.size(sizes.join(', '));
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 380, minWidth: 260),
        child: PaperLabel(
          child: Column(
            children: [
              if (perfume.brand case final brand?) ...[
                Text(brand, style: text.bodyLarge, textAlign: .center),
                const SizedBox(height: 4),
              ],
              Semantics(
                header: true,
                child: Text(
                  perfume.name,
                  style: text.headlineMedium,
                  textAlign: .center,
                ),
              ),
              const SizedBox(height: 10),
              Text(
                perfumeKind(
                  strings,
                  concentrationName(perfume.concentration),
                  perfume.gender,
                ),
                style: text.bodyMedium,
                textAlign: .center,
              ),
              AnimatedSwitcher(
                duration: MediaQuery.disableAnimationsOf(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 180),
                child: Text(
                  size,
                  key: ValueKey(size),
                  style: text.labelLarge,
                  textAlign: .center,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The sizes and the types, where there is something to choose.
class const _Choices(final PerfumeState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final cubit = context.read<PerfumeCubit>();
    final sizes = state.sizes;
    final types = state.types;
    // A type left alone after a refresh may still be a hidden one.
    final chooseTypes = types.length > 1 || types.any(state.hidden.contains);
    if (sizes.length < 2 && !chooseTypes) return const SizedBox.shrink();
    return PageWidth(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      child: Column(
        crossAxisAlignment: .stretch,
        children: [
          if (sizes.length > 1)
            _ChoiceRow(strings.sizes, [
              ChoiceChip(
                label: Text(strings.allSizes),
                selected: state.sizeMl == null,
                onSelected: (_) => cubit.selectSize(null),
              ),
              for (final size in sizes)
                ChoiceChip(
                  label: Text(strings.size('$size')),
                  selected: state.sizeMl == size,
                  onSelected: (_) => cubit.selectSize(size),
                ),
            ]),
          if (chooseTypes)
            _ChoiceRow(strings.types, [
              for (final type in types)
                // Ticked, unlike the sizes: several can be on at once.
                FilterChip(
                  showCheckmark: true,
                  checkmarkColor: AppColors.ink,
                  selectedColor: AppColors.paleJuice,
                  labelStyle: Theme.of(context).textTheme.labelLarge,
                  label: Text(typeName(strings, type)),
                  selected: !state.hidden.contains(type),
                  onSelected: (_) => cubit.toggleType(type),
                ),
            ]),
        ],
      ),
    );
  }
}

class const _ChoiceRow(final String title, final List<Widget> chips)
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Column(
      crossAxisAlignment: .start,
      children: [
        Text(title, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 2),
        Wrap(spacing: 8, runSpacing: 4, children: chips),
      ],
    ),
  );
}

/// Whether the prices are being read, and what could not be.
class const _Notices(final PerfumeState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    if (state.refreshing) {
      return PageWidth(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
        child: Semantics(
          liveRegion: true,
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Text(strings.refreshing, style: text.bodyMedium),
              const SizedBox(height: 8),
              const LinearProgressIndicator(minHeight: 3),
            ],
          ),
        ),
      );
    }
    final offers = state.details?.offers ?? const [];
    final problems = [
      if (state.refreshFailed)
        offers.isEmpty ? strings.shopsNotRead : strings.refreshFailed,
      for (final MapEntry(key: code, value: status)
          in state.notRefreshed.entries)
        if (shopNames[code] ?? code case final shop)
          if (status == .reading)
            strings.shopBeingRead(shop)
          else if (offers.any((offer) => offer.shopName == shop))
            strings.shopNotRefreshed(shop)
          else
            strings.shopNotRead(shop),
    ];
    if (problems.isEmpty) return const SizedBox.shrink();
    return PageWidth(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      child: Semantics(
        liveRegion: true,
        child: Column(
          crossAxisAlignment: .start,
          children: [
            for (final problem in problems)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text(
                  problem,
                  style: text.bodyMedium!.copyWith(color: AppColors.warning),
                ),
              ),
            TextButton(
              onPressed: () =>
                  unawaited(context.read<PerfumeCubit>().refresh()),
              child: Text(strings.refresh),
            ),
          ],
        ),
      ),
    );
  }
}

class const _SectionTitle(final String title) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => PageWidth(
    padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
    child: SizedBox(
      width: double.infinity,
      child: Semantics(
        header: true,
        child: Text(title, style: Theme.of(context).textTheme.titleLarge),
      ),
    ),
  );
}

class const _OfferRow(final Offer offer, {required final bool cheapest})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final ink = offer.inStock ? AppColors.ink : AppColors.quietInk;
    return Material(
      color: cheapest ? AppColors.paleJuice : Colors.transparent,
      child: InkWell(
        onTap: () => unawaited(_open(offer.url)),
        child: Semantics(
          link: true,
          hint: strings.openShop(offer.shopName),
          child: PageWidth(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: .start,
                    children: [
                      Wrap(
                        spacing: 10,
                        runSpacing: 4,
                        crossAxisAlignment: .center,
                        children: [
                          Text(
                            Formatters.price(
                              offer.amountCents,
                              context.language,
                            ),
                            style: text.titleMedium!.copyWith(color: ink),
                          ),
                          if (offer.type != .bottle)
                            TypeTag(typeName(strings, offer.type)),
                          if (offer.inStock && offer.preOrder)
                            TypeTag(strings.preOrder),
                          if (!offer.inStock)
                            Text(
                              strings.outOfStock,
                              style: text.labelLarge!.copyWith(
                                color: AppColors.warning,
                              ),
                            ),
                        ],
                      ),
                      Text(
                        '${offer.shopName}, ${sizeName(strings, offer.sizeMl)}',
                        style: text.bodyMedium!.copyWith(color: ink),
                      ),
                      if (contentsText(strings, offer) case final contents?)
                        Text(contents, style: text.bodyMedium),
                      if (offer.inStock && offer.preOrder)
                        Text(strings.preOrderNote, style: text.bodyMedium),
                      Text(
                        deliveryText(strings, context.language, offer),
                        style: text.bodySmall,
                      ),
                      if (offer.notToIslands)
                        Text(strings.notToIslands, style: text.bodySmall),
                      Text(
                        checkedText(strings, offer.checkedAt, clock.now()),
                        style: text.bodySmall,
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                const Icon(
                  Icons.open_in_new,
                  size: 20,
                  color: AppColors.quietInk,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Of one size: several would be several prices a day.
class const _History(final PerfumeState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final history = state.history;
    final Widget child;
    if (state.shownSize == null) {
      // Only gift sets that do not state a size.
      if (state.sizes.isEmpty) return const SizedBox.shrink();
      child = Text(strings.historyChoose);
    } else if (history == null) {
      return const SizedBox.shrink();
    } else {
      child = history.isEnough
          ? PriceHistoryChart(history)
          : Text(
              history.points.isEmpty
                  ? strings.historyNone
                  : strings.historyShort,
            );
    }
    return Column(
      children: [
        _SectionTitle(strings.history),
        PageWidth(
          child: SizedBox(width: double.infinity, child: child),
        ),
      ],
    );
  }
}

class const _LowestSeen(final List<LowestPrice> prices)
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    return Column(
      children: [
        _SectionTitle(strings.lowestSeen),
        PageWidth(
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              for (final price in prices)
                _Fact(
                  '${typeName(strings, price.type ?? .bottle)}, '
                  '${sizeName(strings, price.sizeMl)}',
                  strings.lowestOn(
                    Formatters.price(price.cents, context.language),
                    Formatters.date(price.seenAt),
                  ),
                ),
              Text(
                strings.lowestSeenNote,
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class const _Notes(final PerfumeNotes notes) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    return Column(
      children: [
        _SectionTitle(strings.notes),
        PageWidth(
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              if (notes.family case final family?)
                _Fact(strings.family, family),
              for (final (name, words) in [
                (strings.topNotes, notes.top),
                (strings.heartNotes, notes.heart),
                (strings.baseNotes, notes.base),
              ])
                if (words.isNotEmpty) _Fact(name, words.join(', ')),
              if (notes.all.isNotEmpty)
                Text(
                  notes.all.join(', '),
                  style: Theme.of(context).textTheme.bodyLarge,
                ),
              if (notes.page.isNotEmpty)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => unawaited(_open(notes.page)),
                    child: Text(strings.notesSource),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A name, and under it what it is.
class const _Fact(final String name, final String value)
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: .start,
        children: [
          Text(name, style: text.bodySmall),
          Text(value, style: text.bodyLarge),
        ],
      ),
    );
  }
}
