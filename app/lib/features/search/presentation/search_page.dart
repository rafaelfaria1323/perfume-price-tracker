import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/language_cubit.dart';
import '../../../core/strings.dart';
import '../../../core/widgets.dart';
import '../../auth/domain/auth_repository.dart';
import '../../perfume/domain/perfume.dart';
import '../../perfume/presentation/offer_text.dart';
import '../domain/search_repository.dart';
import 'search_cubit.dart';

/// Expects a [SearchCubit] above it.
class const SearchPage({super.key, required final AuthRepository auth})
    extends StatefulWidget {
  @override
  State<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<SearchPage> {
  bool _onTop = true;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final onTop = ModalRoute.isCurrentOf(context) ?? true;
    if (onTop && !_onTop) {
      unawaited(context.read<SearchCubit>().searchAgain());
    }
    _onTop = onTop;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Column(
      children: [
        JuiceBand(
          child: Column(
            crossAxisAlignment: .stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      context.strings.appName,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  _Menu(widget.auth),
                ],
              ),
              const SizedBox(height: 8),
              const _SearchField(),
            ],
          ),
        ),
        const Expanded(child: _Results()),
      ],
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
        onPressed: auth.signOut,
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

class const _SearchField() extends StatefulWidget {
  @override
  State<_SearchField> createState() => _SearchFieldState();
}

class _SearchFieldState extends State<_SearchField> {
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

  @override
  Widget build(BuildContext context) => TextField(
    controller: _text,
    autofocus: true,
    autocorrect: false,
    textInputAction: TextInputAction.search,
    style: Theme.of(context).textTheme.bodyLarge,
    decoration: InputDecoration(
      hintText: context.strings.searchHint,
      prefixIcon: const Icon(Icons.search),
      suffixIcon: ListenableBuilder(
        listenable: _text,
        builder: (context, _) => _text.text.isEmpty
            ? const SizedBox.shrink()
            : IconButton(
                tooltip: context.strings.clearSearch,
                icon: const Icon(Icons.close),
                onPressed: _clear,
              ),
      ),
    ),
    onChanged: context.read<SearchCubit>().queryChanged,
  );
}

class const _Results() extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    return BlocBuilder<SearchCubit, SearchState>(
      builder: (context, state) => switch (state) {
        SearchState(status: .idle) => _message(
          PageMessage(text: strings.searchIntro),
        ),
        SearchState(status: .failed) => _message(
          PageMessage(
            text: strings.searchFailed,
            action: strings.retry,
            onAction: () => unawaited(context.read<SearchCubit>().retry()),
          ),
        ),
        SearchState(status: .loaded, results: []) => _message(
          PageMessage(
            text: strings.nothingFound(state.query),
            help: strings.nothingFoundHelp,
          ),
        ),
        SearchState(:final results, :final status) => Column(
          children: [
            SizedBox(
              height: 3,
              child: status == .loading
                  ? const LinearProgressIndicator()
                  : null,
            ),
            Expanded(
              child: EveryMinute(
                builder: (context) => ListView.separated(
                  padding: const EdgeInsets.only(bottom: 24),
                  itemCount:
                      results.length + (results.length < searchLimit ? 0 : 1),
                  separatorBuilder: (_, _) => const Divider(),
                  itemBuilder: (_, index) => index < results.length
                      ? _Result(results[index])
                      : PageMessage(text: strings.moreResults(searchLimit)),
                ),
              ),
            ),
          ],
        ),
      },
    );
  }

  Widget _message(Widget message) => SingleChildScrollView(child: message);
}

class const _Result(final PerfumeSummary perfume) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final lowest = perfume.lowest;
    final name = Column(
      crossAxisAlignment: .start,
      children: [
        if (perfume.brand case final brand?)
          Text(brand, style: text.bodyMedium),
        Text(perfume.name, style: text.titleSmall),
        Text(
          perfumeKind(
            strings,
            concentrationName(perfume.concentration),
            perfume.gender,
          ),
          style: text.bodySmall,
        ),
      ],
    );
    final price = lowest == null
        ? null
        : Text(
            strings.fromPrice(Formatters.price(lowest.cents, context.language)),
            style: text.titleSmall!.copyWith(fontWeight: FontWeight.w600),
          );
    // Beside the name while the text leaves room for both.
    final beside = MediaQuery.textScalerOf(context).scale(16) < 21;
    return InkWell(
      onTap: () => context.go('/perfume/${perfume.id}'),
      child: PageWidth(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        child: Column(
          crossAxisAlignment: .stretch,
          children: [
            if (beside && price != null)
              Row(
                crossAxisAlignment: .end,
                children: [
                  Expanded(child: name),
                  const SizedBox(width: 16),
                  price,
                ],
              )
            else ...[
              name,
              ?price,
            ],
            const SizedBox(height: 2),
            if (lowest == null)
              Text(strings.noPriceYet, style: text.bodySmall)
            else ...[
              Wrap(
                alignment: beside ? .end : .start,
                crossAxisAlignment: .center,
                spacing: 8,
                runSpacing: 4,
                children: [
                  if (lowest.type != .bottle)
                    TypeTag(typeName(strings, lowest.type)),
                  Text(_what(strings, lowest), style: text.bodySmall),
                ],
              ),
              Text(
                checkedText(strings, lowest.checkedAt, clock.now()),
                style: text.bodySmall,
                textAlign: beside ? .end : .start,
              ),
            ],
          ],
        ),
      ),
    );
  }

  static String _what(AppLocalizations strings, LowestOffer lowest) => [
    if (lowest.type == .bottle) typeName(strings, lowest.type),
    sizeName(strings, lowest.sizeMl),
    if (!lowest.deliveryKnown) strings.deliveryUnknown,
  ].join(', ');
}
