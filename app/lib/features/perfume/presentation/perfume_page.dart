import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/app_nav.dart';
import '../../../core/bottle.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../follows/domain/follow.dart';
import '../../follows/presentation/follow_button.dart';
import '../../follows/presentation/follows_cubit.dart';
import '../domain/offer.dart';
import '../domain/offer_ranking.dart';
import '../domain/perfume.dart';
import '../domain/perfume_repository.dart';
import 'offer_text.dart';
import 'perfume_cubit.dart';
import 'price_history_chart.dart';
import 'scent_text.dart';
import 'type_shelf.dart';

/// Shop pages and Scento open in a new tab; nothing but https does.
Future<void> _open(String address) async {
  final uri = Uri.tryParse(address);
  if (uri == null || uri.scheme != 'https') return;
  await launchUrl(uri, webOnlyWindowName: '_blank');
}

/// Expects a [PerfumeCubit] above it. [under]: where it was opened from.
class const PerfumePage({super.key, final AppPlace under = .home})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    return Scaffold(
      bottomNavigationBar: AppNav(under),
      body: BlocConsumer<PerfumeCubit, PerfumeState>(
        listenWhen: (before, now) => before.movedTo != now.movedTo,
        // In place of this address, which leads nowhere from now on.
        listener: (context, state) {
          // Who followed this one follows the other now.
          unawaited(context.read<FollowsCubit>().load());
          final place = under == .home ? '' : under.path;
          Router.neglect(
            context,
            () => context.go('$place/perfume/${state.movedTo}'),
          );
        },
        builder: (context, state) => ListView(
          padding: const EdgeInsets.only(bottom: 32),
          children: [
            _Top(state, under: under),
            ...switch (state.status) {
              .loading => const [LinearProgressIndicator()],
              .missing => [
                PageMessage(
                  text: strings.perfumeMissing,
                  action: strings.goBack,
                  onAction: () => context.go(under.path),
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
    final perfume = state.details!.perfume;
    final nothing = state.details!.offers.isEmpty;
    // Every shop answered, and none sells it.
    final nobody =
        nothing &&
        !state.refreshing &&
        !state.refreshFailed &&
        state.notRefreshed.isEmpty;
    final lowest = state.lowest;
    final notes = perfume.notes;
    return [
      TypeShelf(
        shelf: state.shelf,
        chosen: state.chosen,
        // With one size there is nothing to choose, so no size on the page.
        sizeMl: state.sizes.length < 2 ? null : state.sizeMl,
        liquid: liquidOf(notes?.family),
        empty: nobody,
        onChosen: context.read<PerfumeCubit>().toggleType,
      ),
      _Sizes(state),
      _Target(state),
      _Notices(state),
      if (!nothing)
        _Offers(state)
      else if (nobody)
        BlocBuilder<FollowsCubit, FollowsState>(
          builder: (context, follows) => PageMessage(
            text: strings.noOffers,
            help: follows.of(perfume.id) == null
                ? strings.noOffersHelp
                : strings.noOffersFollowed,
          ),
        )
      else if (state.refreshing) ...[
        _SectionTitle(strings.offers),
        PageWidth(
          child: SizedBox(
            width: double.infinity,
            child: Text(
              strings.offersSoon,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        ),
      ],
      if (!nothing) _History(state),
      if (lowest.isNotEmpty) _LowestSeen(lowest),
      if (notes != null && !notes.isEmpty) _Notes(notes),
    ];
  }
}

/// The way back, the heart and the perfume's name, in the colour of its scent.
class const _Top(final PerfumeState state, {required final AppPlace under})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final perfume = state.details?.perfume;
    return ColoredBox(
      color: liquidOf(perfume?.notes?.family).tile,
      child: SafeArea(
        bottom: false,
        child: PageWidth(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Row(
                mainAxisAlignment: .spaceBetween,
                children: [
                  BackArrow(strings.goBack, to: under.path),
                  if (perfume != null)
                    Transform.translate(
                      // The heart itself ends where the text does.
                      offset: const Offset(12, 0),
                      child: FollowButton(perfumeId: perfume.id),
                    ),
                ],
              ),
              if (perfume != null) ...[
                const SizedBox(height: 4),
                if (perfume.brand case final brand?)
                  Text(brand, style: text.bodyLarge),
                Semantics(
                  header: true,
                  child: LargeWords(
                    perfume.name,
                    style: text.displaySmall,
                    most: 1.2,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  perfumeKind(
                    strings,
                    perfume.concentration,
                    perfume.gender,
                    perfume.notes?.family,
                  ),
                  style: text.bodyMedium,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// The sizes, where there is something to choose.
class const _Sizes(final PerfumeState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final cubit = context.read<PerfumeCubit>();
    final sizes = state.sizes;
    if (sizes.length < 2) return const SizedBox.shrink();
    return PageWidth(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
      child: Semantics(
        container: true,
        explicitChildNodes: true,
        label: strings.sizes,
        child: SizedBox(
          width: double.infinity,
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final size in [null, ...sizes])
                ChoiceChip(
                  label: Text(
                    size == null ? strings.allSizes : strings.size('$size'),
                  ),
                  selected: state.sizeMl == size,
                  onSelected: (_) => cubit.selectSize(size),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// What it is followed for, against the prices of this page.
class const _Target(final PerfumeState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final PerfumeDetails(:perfume, :offers) = state.details!;
    return BlocBuilder<FollowsCubit, FollowsState>(
      builder: (context, follows) {
        final choice = follows.of(perfume.id)?.choice;
        if (choice == null) return const SizedBox.shrink();
        final FollowChoice(:targetCents, :sizeMl, :types) = choice;
        final offer = cheapestFor(offers, sizeMl: sizeMl, types: types);
        String price(int cents) => Formatters.price(cents, context.language);
        final words = Column(
          crossAxisAlignment: .start,
          children: [
            Text(switch (targetCents) {
              null => strings.noTarget,
              final target when offer != null && offer.priceCents <= target =>
                strings.targetIsReached(price(target)),
              final target => strings.targetIs(price(target)),
            }, style: text.labelLarge),
            Text(
              [
                if (sizeMl == null)
                  strings.everySize
                else
                  strings.size('$sizeMl'),
                if (types.length == OfferType.values.length)
                  strings.allTypes
                else
                  for (final type in OfferType.values)
                    if (types.contains(type)) typeName(strings, type),
              ].join(', '),
              style: text.bodySmall,
            ),
            if (offer != null) ...[
              Text(
                _sentence(
                  strings.atShopFor(
                    typeOfSize(strings, offer),
                    offer.shopName,
                    price(offer.priceCents),
                  ),
                ),
                style: text.bodySmall,
              ),
              Text(
                checkedText(strings, offer.checkedAt, clock.now()),
                style: text.bodySmall,
              ),
            ] else if (offers.isNotEmpty)
              Text(strings.followNoPrice, style: text.bodySmall),
          ],
        );
        final change = TextButton(
          onPressed: () => openFollowSheet(context, perfume.id),
          child: Text(strings.change),
        );
        return PageCard(
          child: largeText(context)
              ? Column(crossAxisAlignment: .start, children: [words, change])
              : Row(
                  children: [
                    Expanded(child: words),
                    const SizedBox(width: 16),
                    change,
                  ],
                ),
        );
      },
    );
  }

  static String _sentence(String words) =>
      words[0].toUpperCase() + words.substring(1);
}

/// Whether the prices are being read, and what could not be.
class const _Notices(final PerfumeState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    if (state.refreshing) {
      return PageCard(
        child: Semantics(
          liveRegion: true,
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Text(strings.refreshing, style: text.bodyMedium),
              const SizedBox(height: 10),
              const LinearProgressIndicator(
                borderRadius: BorderRadius.all(Radius.circular(2)),
              ),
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
    return PageCard(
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
    padding: const EdgeInsets.fromLTRB(20, 26, 20, 4),
    child: SizedBox(
      width: double.infinity,
      child: Semantics(
        header: true,
        child: Text(title, style: Theme.of(context).textTheme.titleLarge),
      ),
    ),
  );
}

/// Where to buy it: the first few, and the rest when asked for.
class const _Offers(final PerfumeState state) extends StatefulWidget {
  @override
  State<_Offers> createState() => _OffersState();
}

class _OffersState extends State<_Offers> {
  static const _few = 6;
  bool _all = false;

  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final offers = widget.state.visible;
    final liquid = liquidOf(widget.state.details?.perfume.notes?.family);
    final shown = _all || offers.length <= _few
        ? offers
        : offers.take(_few).toList();
    return Column(
      crossAxisAlignment: .stretch,
      children: [
        _SectionTitle(strings.offers),
        PageWidth(
          child: SizedBox(
            width: double.infinity,
            child: Text(
              strings.offersNote,
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        ),
        const SizedBox(height: 4),
        for (final (index, offer) in shown.indexed) ...[
          if (index > 0) const PageWidth(child: Divider()),
          _OfferRow(offer, liquid),
        ],
        if (shown.length < offers.length)
          PageWidth(
            child: Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => setState(() => _all = true),
                child: Text(strings.allOffers(offers.length)),
              ),
            ),
          ),
      ],
    );
  }
}

class const _OfferRow(final Offer offer, final Liquid liquid)
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final large = largeText(context);
    final small = text.bodySmall;
    final checked = checkedText(strings, offer.checkedAt, clock.now());
    final drawing = BottleDrawing(
      type: offer.type,
      liquid: offer.inStock ? liquid : AppColors.soldOut,
      width: 36,
    );
    final shop = Text(offer.shopName, style: text.labelLarge);
    final price = Text(
      Formatters.price(offer.priceCents, context.language),
      style: offer.inStock
          ? text.titleMedium
          : text.titleMedium!.copyWith(
              fontWeight: FontWeight.w400,
              color: AppColors.quietInk,
            ),
    );
    const opens = Icon(Icons.open_in_new, size: 18, color: AppColors.quietInk);
    final about = [
      TaggedText(
        tags: offerTags(
          strings,
          offer.type,
          preOrder: offer.inStock && offer.preOrder,
        ),
        text: [
          sizeAndType(strings, offer.type, offer.sizeMl),
          ?contentsText(strings, offer),
        ].join(', '),
      ),
      if (offer.inStock && offer.preOrder)
        Text(strings.preOrderNote, style: small),
      if (offer.notToIslands) Text(strings.notToIslands, style: small),
      if (offer.inStock)
        Text(checked, style: small)
      else
        Text(
          strings.outOfStockChecked(checked),
          style: small!.copyWith(
            fontWeight: FontWeight.w600,
            color: AppColors.ink,
          ),
        ),
    ];
    return InkWell(
      onTap: () => unawaited(_open(offer.url)),
      child: Semantics(
        link: true,
        hint: strings.openShop(offer.shopName),
        child: PageWidth(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
          child: large
              ? Column(
                  crossAxisAlignment: .stretch,
                  children: [
                    Row(
                      children: [
                        drawing,
                        const SizedBox(width: 14),
                        Expanded(child: shop),
                        opens,
                      ],
                    ),
                    const SizedBox(height: 4),
                    price,
                    ...about,
                  ],
                )
              : Row(
                  children: [
                    drawing,
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: .stretch,
                        children: [shop, ...about],
                      ),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: .end,
                      children: [price, const SizedBox(height: 4), opens],
                    ),
                  ],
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
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              if (state.aboveLowest case (:final type, :final cents))
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Text(
                    cents == 0
                        ? strings.isLowest(typeName(strings, type))
                        : strings.aboveLowest(
                            typeName(strings, type),
                            Formatters.price(cents, context.language),
                          ),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
              child,
            ],
          ),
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
              for (final (name, words) in [
                (strings.topNotes, notes.top),
                (strings.heartNotes, notes.heart),
                (strings.baseNotes, notes.base),
              ])
                if (words.isNotEmpty)
                  _Fact(name, notesText(words, context.language)),
              if (notes.all.isNotEmpty)
                Text(
                  notesText(notes.all, context.language),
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

/// A name, and beside it what it is; under it when the text is large.
class const _Fact(final String name, final String value)
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final large = largeText(context);
    final fact = Text(value, style: text.bodyMedium);
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: large
          ? Column(
              crossAxisAlignment: .stretch,
              children: [
                Text(name, style: text.bodySmall),
                fact,
              ],
            )
          : Row(
              crossAxisAlignment: .baseline,
              textBaseline: TextBaseline.alphabetic,
              children: [
                SizedBox(width: 106, child: Text(name, style: text.bodySmall)),
                Expanded(child: fact),
              ],
            ),
    );
  }
}
