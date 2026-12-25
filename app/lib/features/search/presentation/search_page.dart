import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/language_cubit.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../../alerts/presentation/alerts_cubit.dart';
import '../../auth/domain/auth_repository.dart';
import '../../follows/presentation/follows_cubit.dart';
import '../../perfume/presentation/perfume_row.dart';
import '../domain/search_repository.dart';
import 'search_cubit.dart';

/// Expects a [SearchCubit] above it.
class const SearchPage({super.key, required final AuthRepository auth})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Scaffold(
    body: OnShow(
      // Prices may be known since it was left. The first time there is
      // nothing to search for yet.
      onShow: () => unawaited(context.read<SearchCubit>().searchAgain()),
      child: Column(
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
                    _Menu(auth),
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
          Column(
            children: [
              PageMessage(text: strings.searchIntro),
              const _Shortcuts(),
            ],
          ),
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
                      ? PerfumeRow(
                          perfume: results[index],
                          noPrice: strings.noPriceYet,
                          onTap: () =>
                              context.go('/perfume/${results[index].id}'),
                        )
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

/// What else there is, while nothing is searched for.
class const _Shortcuts() extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final follows = context.watch<FollowsCubit>().state;
    final alerts = context.watch<AlertsCubit>().state;
    return Column(
      children: [
        const Divider(),
        _Shortcut(
          Icons.favorite_border,
          strings.following,
          follows.status == .ready
              ? strings.followingCount(follows.follows.length)
              : null,
          '/following',
        ),
        const Divider(),
        _Shortcut(
          Icons.notifications_none,
          strings.alerts,
          alerts.status == .ready ? strings.alertsNew(alerts.unread) : null,
          '/alerts',
          strong: alerts.unread > 0,
        ),
        const Divider(),
      ],
    );
  }
}

class const _Shortcut(
  final IconData icon,
  final String name,
  final String? count,
  final String page, {
  final bool strong = false,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Material(
      color: strong ? AppColors.paleJuice : Colors.transparent,
      child: InkWell(
        onTap: () => context.go(page),
        child: PageWidth(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
          child: Row(
            children: [
              Icon(icon),
              const SizedBox(width: 14),
              Expanded(
                child: Wrap(
                  alignment: .spaceBetween,
                  crossAxisAlignment: .center,
                  spacing: 12,
                  children: [
                    Text(name, style: text.titleSmall),
                    if (count case final count?)
                      Text(
                        count,
                        style: strong ? text.labelLarge : text.bodySmall,
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
