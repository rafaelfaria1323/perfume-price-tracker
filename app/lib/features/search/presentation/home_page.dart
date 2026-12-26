import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/app_nav.dart';
import '../../../core/bottle.dart';
import '../../../core/formatters.dart';
import '../../../core/language_cubit.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../alerts/presentation/alerts_cubit.dart';
import '../../auth/domain/auth_repository.dart';
import '../../follows/domain/follow.dart';
import '../../follows/presentation/follow_row.dart';
import '../../follows/presentation/follows_cubit.dart';
import '../../perfume/domain/offer.dart';
import '../../perfume/presentation/offer_text.dart';
import '../../perfume/presentation/perfume_row.dart';
import '../../perfume/presentation/scent_text.dart';
import '../domain/search_repository.dart';
import 'search_cubit.dart';

/// The search, and under it what is followed until something is searched for.
/// Expects a [SearchCubit] above it.
class const HomePage({super.key, required final AuthRepository auth})
    extends StatefulWidget {
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _clear() {
    _text.clear();
    context.read<SearchCubit>().queryChanged('');
  }

  /// Prices may be known, or changed, since it was left.
  void _refresh() {
    unawaited(context.read<SearchCubit>().searchAgain());
    final follows = context.read<FollowsCubit>();
    // At the start the app is reading them already.
    if (follows.state.status != .loading) unawaited(follows.load());
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    bottomNavigationBar: AppNav(
      .home,
      onAgain: () {
        FocusManager.instance.primaryFocus?.unfocus();
        _clear();
      },
    ),
    body: OnShow(
      onShow: _refresh,
      child: SafeArea(
        child: BlocBuilder<SearchCubit, SearchState>(
          builder: (context, state) => Column(
            children: [
              if (state.status == .idle)
                PageTitle(context.strings.appName, menu: _Menu(widget.auth)),
              PageWidth(
                // The same field when the title over it goes.
                key: const ValueKey('search'),
                padding: EdgeInsets.fromLTRB(
                  20,
                  state.status == .idle ? 0 : 12,
                  20,
                  10,
                ),
                child: _SearchField(_text, onClear: _clear),
              ),
              Expanded(
                child: state.status == .idle ? const _Home() : _Results(state),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class const _Menu(final AuthRepository auth) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => MenuAnchor(
    menuChildren: [
      MenuItemButton(
        onPressed: () => context.read<LanguageCubit>().choose(
          context.language == .portuguese ? .english : .portuguese,
        ),
        // In the language it changes to.
        child: Text(context.language == .portuguese ? 'English' : 'Português'),
      ),
      MenuItemButton(
        onPressed: () async {
          await context.read<AlertsCubit>().leaving();
          await auth.signOut();
        },
        child: Text(context.strings.signOut),
      ),
    ],
    builder: (context, menu, _) => IconButton(
      tooltip: context.strings.menu,
      icon: const Icon(Icons.more_vert),
      onPressed: () => menu.isOpen ? menu.close() : menu.open(),
    ),
  );
}

class const _SearchField(
  final TextEditingController text, {
  required final VoidCallback onClear,
}) extends StatelessWidget {
  static const _pill = BorderRadius.all(Radius.circular(27));

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: text,
    builder: (context, _) {
      final written = text.text.isNotEmpty;
      const outline = FieldBorder(
        borderRadius: _pill,
        borderSide: BorderSide(color: AppColors.ink, width: 2),
      );
      return TextField(
        controller: text,
        autocorrect: false,
        textInputAction: TextInputAction.search,
        style: Theme.of(context).textTheme.bodyLarge,
        decoration: InputDecoration(
          hint: LargeWords(
            context.strings.searchHint,
            style: Theme.of(context).textTheme.bodyLarge!
                .copyWith(color: AppColors.quietInk),
            most: 1.5,
          ),
          fillColor: written ? AppColors.page : AppColors.surface,
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 20,
            vertical: 15,
          ),
          focusedBorder: outline,
          enabledBorder: written
              ? outline
              : const FieldBorder(
                  borderRadius: _pill,
                  borderSide: BorderSide(color: AppColors.surface, width: 2),
                ),
          // Large text needs its room.
          prefixIcon: largeText(context) ? null : const Icon(Icons.search),
          suffixIcon: written
              ? IconButton(
                  tooltip: context.strings.clearSearch,
                  icon: const Icon(Icons.close),
                  onPressed: onClear,
                )
              : null,
        ),
        onChanged: context.read<SearchCubit>().queryChanged,
      );
    },
  );
}

/// What a search found.
class const _Results(final SearchState state) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final SearchState(:results, :status) = state;
    if (status == .failed) {
      return _message(
        PageMessage(
          text: strings.searchFailed,
          action: strings.retry,
          onAction: () => unawaited(context.read<SearchCubit>().retry()),
        ),
      );
    }
    if (status == .loaded && results.isEmpty) {
      return _message(
        PageMessage(
          drawing: const BottleDrawing(liquid: AppColors.empty, width: 84),
          text: strings.nothingFound(state.query),
          help: strings.nothingFoundHelp,
        ),
      );
    }
    final small = Theme.of(context).textTheme.bodySmall;
    Widget note(String text) => PageWidth(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 6),
      child: SizedBox(
        width: double.infinity,
        child: Text(text, style: small),
      ),
    );
    return Column(
      children: [
        SizedBox(
          height: 3,
          child: status == .loading ? const LinearProgressIndicator() : null,
        ),
        Expanded(
          child: EveryMinute(
            builder: (context) => ListView(
              padding: const EdgeInsets.only(bottom: 24),
              children: [
                if (results.isNotEmpty) note(strings.withoutDeliveryAll),
                for (final perfume in results) _row(context, perfume),
                if (results.length >= searchLimit)
                  note(strings.moreResults(searchLimit)),
              ],
            ),
          ),
        ),
      ],
    );
  }

  static Widget _row(BuildContext context, PerfumeSummary perfume) {
    final strings = context.strings;
    final small = Theme.of(context).textTheme.bodySmall;
    final lowest = perfume.lowest;
    return PerfumeRow(
      brand: perfume.brand,
      name: perfume.name,
      concentration: perfume.concentration,
      gender: perfume.gender,
      family: perfume.family,
      type: lowest?.type ?? .bottle,
      cents: lowest?.cents,
      onTap: () => context.go('/perfume/${perfume.id}'),
      lines: [
        if (lowest == null)
          Text(strings.noPriceYet, style: small)
        else ...[
          TaggedText(
            tags: offerTags(strings, lowest.type, preOrder: lowest.preOrder),
            text: sizeAndType(strings, lowest.type, lowest.sizeMl),
          ),
          Text(
            checkedText(strings, lowest.checkedAt, clock.now()),
            style: small,
          ),
        ],
      ],
    );
  }

  static Widget _message(Widget message) =>
      SingleChildScrollView(child: message);
}

/// While nothing is searched for.
class const _Home() extends StatelessWidget {
  /// Of what is followed; the rest is one tap away.
  static const _rows = 3;

  @override
  Widget build(BuildContext context) => EveryMinute(
    builder: (context) => BlocBuilder<FollowsCubit, FollowsState>(
      builder: (context, state) => ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: switch (state) {
          FollowsState(status: .loading) => const [LinearProgressIndicator()],
          FollowsState(status: .failed) => [
            PageMessage(
              text: context.strings.followingFailed,
              action: context.strings.retry,
              onAction: () => unawaited(context.read<FollowsCubit>().load()),
            ),
          ],
          FollowsState(follows: []) => _empty(context),
          FollowsState(:final follows) => _following(context, follows),
        },
      ),
    ),
  );

  static List<Widget> _empty(BuildContext context) {
    final strings = context.strings;
    return [
      PageWidth(
        padding: const EdgeInsets.fromLTRB(20, 30, 20, 0),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 360),
            child: BottleShelf(
              liquids: List.filled(OfferType.values.length, AppColors.lilac),
              names: [
                for (final type in OfferType.values) typeName(strings, type),
              ],
            ),
          ),
        ),
      ),
      PageMessage(text: strings.homeEmpty, help: strings.homeEmptyHelp),
    ];
  }

  static List<Widget> _following(BuildContext context, List<Follow> follows) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final ordered = reachedFirst(follows);
    final reached = ordered.first.reached ? ordered.first : null;
    final rest = ordered.skip(reached == null ? 0 : 1).take(_rows);
    return [
      if (reached != null) _ReachedCard(reached),
      if (rest.isNotEmpty)
        PageWidth(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 4),
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Wrap(
                alignment: .spaceBetween,
                crossAxisAlignment: .center,
                spacing: 12,
                children: [
                  Semantics(
                    header: true,
                    child: Text(strings.following, style: text.titleLarge),
                  ),
                  TextButton(
                    onPressed: () => context.go('/following'),
                    child: Text(strings.seeAll),
                  ),
                ],
              ),
              Text(strings.withoutDeliveryAll, style: text.bodySmall),
            ],
          ),
        ),
      for (final follow in rest)
        FollowRow(
          follow,
          onTap: () => context.go('/perfume/${follow.perfumeId}'),
        ),
    ];
  }
}

/// The news: a followed perfume at or under its target.
class const _ReachedCard(final Follow follow) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final small = text.bodySmall!.copyWith(color: AppColors.ink);
    final liquid = liquidOf(follow.family);
    final lowest = follow.lowest!;
    final what = sizeAndType(strings, lowest.type, lowest.sizeMl);
    final drawing = BottleDrawing(type: lowest.type, liquid: liquid, width: 74);
    final words = Column(
      crossAxisAlignment: .start,
      children: [
        NewsTag(strings.reached),
        const SizedBox(height: 4),
        if (follow.brand case final brand?) Text(brand, style: small),
        Text(follow.name, style: text.titleLarge),
        Text(
          perfumeKind(
            strings,
            follow.concentration,
            follow.gender,
            follow.family,
          ),
          style: small,
        ),
        LargeWords(
          Formatters.price(lowest.cents, context.language),
          style: text.headlineLarge,
          most: 1.3,
        ),
        TaggedText(
          tags: offerTags(strings, lowest.type, preOrder: lowest.preOrder),
          text: switch (lowest.shopName) {
            final shop? => strings.atShop(what, shop),
            null => what,
          },
          style: small,
        ),
        Text(
          strings.targetIs(
            Formatters.price(follow.choice.targetCents!, context.language),
          ),
          style: small,
        ),
        Text(strings.withoutDelivery, style: small),
        Text(checkedText(strings, lowest.checkedAt, clock.now()), style: small),
      ],
    );
    return PageWidth(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      child: Material(
        color: liquid.tile,
        borderRadius: const BorderRadius.all(Radius.circular(16)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.go('/perfume/${follow.perfumeId}'),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: largeText(context)
                ? Column(
                    crossAxisAlignment: .stretch,
                    children: [
                      Align(alignment: Alignment.centerLeft, child: drawing),
                      const SizedBox(height: 12),
                      words,
                    ],
                  )
                : Row(
                    children: [
                      drawing,
                      const SizedBox(width: 16),
                      Expanded(child: words),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}
