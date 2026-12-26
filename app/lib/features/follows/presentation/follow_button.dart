import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../perfume/domain/offer.dart';
import '../../perfume/domain/offer_ranking.dart';
import '../../perfume/presentation/offer_text.dart';
import '../../perfume/presentation/perfume_cubit.dart';
import '../domain/follow.dart';
import 'follows_cubit.dart';

/// The heart on a perfume's page. Expects a [PerfumeCubit] above it.
class const FollowButton({super.key, required final int perfumeId})
    extends StatelessWidget {
  @override
  Widget build(BuildContext context) => BlocBuilder<FollowsCubit, FollowsState>(
    builder: (context, state) {
      final follow = state.of(perfumeId);
      return IconButton(
        tooltip: follow == null
            ? context.strings.follow
            : context.strings.followed,
        icon: Icon(follow == null ? Icons.favorite_border : Icons.favorite),
        onPressed: switch (state.status) {
          .loading => null,
          // What is followed is not known: saving could undo it.
          .failed => () => unawaited(context.read<FollowsCubit>().load()),
          .ready => () => openFollowSheet(context, perfumeId),
        },
      );
    },
  );
}

/// To follow the perfume, or change what is wanted of it. Expects a
/// [PerfumeCubit] above [context].
void openFollowSheet(BuildContext context, int perfumeId) {
  final cubit = context.read<FollowsCubit>();
  final prices = context.read<PerfumeCubit>();
  final follow = cubit.state.of(perfumeId);
  unawaited(
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _FollowSheet(
        cubit: cubit,
        prices: prices,
        perfumeId: perfumeId,
        followed: follow != null,
        // Who does not follow it yet is offered the size the page shows.
        before: follow?.choice ?? FollowChoice(sizeMl: prices.state.sizeMl),
      ),
    ),
  );
}

class const _FollowSheet({
  required final FollowsCubit cubit,
  required final PerfumeCubit prices,
  required final int perfumeId,
  required final bool followed,
  required final FollowChoice before,
}) extends StatefulWidget {
  @override
  State<_FollowSheet> createState() => _FollowSheetState();
}

class _FollowSheetState extends State<_FollowSheet> {
  late int? _size = widget.before.sizeMl;
  late Set<OfferType> _types = widget.before.types;
  final _target = TextEditingController();
  bool _filled = false;
  bool _checked = false;
  bool _busy = false;
  bool _failed = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Once: this comes again when the keyboard opens.
    if (_filled) return;
    _filled = true;
    if (widget.before.targetCents case final cents?) {
      _target.text = Formatters.typed(cents, context.language);
    }
  }

  @override
  void dispose() {
    _target.dispose();
    super.dispose();
  }

  int? get _cents => Formatters.parsePrice(_target.text);

  bool get _targetWrong => _target.text.trim().isNotEmpty && _cents == null;

  Future<void> _save() async {
    setState(() => _checked = true);
    if (_targetWrong || _types.isEmpty) return;
    await _change(
      widget.cubit.save(
        widget.perfumeId,
        FollowChoice(sizeMl: _size, targetCents: _cents, types: _types),
      ),
    );
  }

  Future<void> _change(Future<bool> change) async {
    setState(() {
      _busy = true;
      _failed = false;
    });
    final done = await change;
    if (!mounted) return;
    if (done) {
      // Closed by hand meanwhile, it would take the page with it.
      if (ModalRoute.of(context)?.isCurrent ?? false) Navigator.pop(context);
    } else {
      setState(() {
        _busy = false;
        _failed = true;
      });
    }
  }

  /// Its prices may still be coming in.
  @override
  Widget build(BuildContext context) => BlocBuilder<PerfumeCubit, PerfumeState>(
    bloc: widget.prices,
    builder: _sheet,
  );

  Widget _sheet(BuildContext context, PerfumeState prices) {
    final strings = context.strings;
    final offers = prices.details?.offers ?? const <Offer>[];
    final sizes = {...prices.sizes, ?widget.before.sizeMl, ?_size}.toList()
      ..sort();
    final cheapest = cheapestFor(offers, sizeMl: _size, types: _types);
    final text = Theme.of(context).textTheme;
    final wrong = text.bodyMedium!.copyWith(color: AppColors.warning);
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        20,
        0,
        20,
        24 +
            MediaQuery.viewInsetsOf(context).bottom +
            MediaQuery.paddingOf(context).bottom,
      ),
      child: Column(
        crossAxisAlignment: .stretch,
        mainAxisSize: .min,
        children: [
          Semantics(
            header: true,
            child: Text(strings.followTitle, style: text.titleLarge),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _target,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            style: text.bodyLarge,
            decoration: InputDecoration(
              labelText: strings.target,
              helperText: strings.targetHelp,
              helperMaxLines: 6,
              errorText: _checked && _targetWrong ? strings.targetWrong : null,
              errorMaxLines: 4,
            ),
            onChanged: (_) => setState(() {}),
            onSubmitted: (_) => _busy ? null : unawaited(_save()),
          ),
          if (sizes.isNotEmpty) ...[
            const SizedBox(height: 18),
            Text(strings.sizes, style: text.labelLarge),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final size in [null, ...sizes])
                  ChoiceChip(
                    label: Text(
                      size == null ? strings.anySize : strings.size('$size'),
                    ),
                    selected: _size == size,
                    onSelected: (_) => setState(() => _size = size),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 18),
          Text(strings.followTypes, style: text.labelLarge),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final type in OfferType.values)
                _TypeChip(
                  typeName(strings, type),
                  chosen: _types.contains(type),
                  onChosen: (chosen) => setState(
                    () => _types = chosen
                        ? {..._types, type}
                        : _types.difference({type}),
                  ),
                ),
            ],
          ),
          if (_checked && _types.isEmpty)
            Text(strings.typeMissing, style: wrong),
          if (cheapest != null) ...[
            const SizedBox(height: 14),
            Text(
              strings.cheapestForChoice(
                typeOfSize(strings, cheapest),
                Formatters.price(cheapest.priceCents, context.language),
              ),
              style: text.bodyMedium,
            ),
            Text(
              checkedText(strings, cheapest.checkedAt, clock.now()),
              style: text.bodySmall,
            ),
          ],
          const SizedBox(height: 12),
          Text(strings.followNote, style: text.bodySmall),
          if (_failed) ...[
            const SizedBox(height: 12),
            Semantics(
              liveRegion: true,
              child: Text(strings.notSaved, style: wrong),
            ),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _save,
            child: Text(widget.followed ? strings.save : strings.follow),
          ),
          if (widget.followed) ...[
            const SizedBox(height: 6),
            Center(
              child: TextButton(
                onPressed: _busy
                    ? null
                    : () => _change(widget.cubit.remove(widget.perfumeId)),
                child: Text(strings.unfollow),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Ticked and outlined, unlike the sizes: several can be on at once.
class const _TypeChip(
  final String name, {
  required final bool chosen,
  required final ValueChanged<bool> onChosen,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => FilterChip(
    showCheckmark: true,
    checkmarkColor: AppColors.ink,
    selectedColor: AppColors.page,
    side: chosen ? const BorderSide(color: AppColors.ink, width: 2) : null,
    labelStyle: Theme.of(context).textTheme.labelLarge,
    label: Text(name),
    selected: chosen,
    onSelected: onChosen,
  );
}
