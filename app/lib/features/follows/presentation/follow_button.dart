import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../perfume/domain/offer.dart';
import '../../perfume/presentation/offer_text.dart';
import '../domain/follow.dart';
import 'follows_cubit.dart';

/// The heart on a perfume's page.
class const FollowButton({
  super.key,
  required final int perfumeId,
  required final List<int> sizes,

  /// The size the page shows, offered to who does not follow it yet.
  final int? sizeMl,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) => BlocBuilder<FollowsCubit, FollowsState>(
    builder: (context, state) {
      final follow = state.of(perfumeId);
      final cubit = context.read<FollowsCubit>();
      return IconButton(
        tooltip: follow == null
            ? context.strings.follow
            : context.strings.followed,
        icon: Icon(follow == null ? Icons.favorite_border : Icons.favorite),
        onPressed: switch (state.status) {
          .loading => null,
          // What is followed is not known: saving could undo it.
          .failed => () => unawaited(cubit.load()),
          .ready => () => unawaited(
            showModalBottomSheet<void>(
              context: context,
              isScrollControlled: true,
              useSafeArea: true,
              backgroundColor: AppColors.glass,
              shape: labelShape,
              builder: (_) => _FollowSheet(
                cubit: cubit,
                perfumeId: perfumeId,
                followed: follow != null,
                before: follow?.choice ?? FollowChoice(sizeMl: sizeMl),
                sizes: {...sizes, ?follow?.choice.sizeMl}.toList()..sort(),
              ),
            ),
          ),
        },
      );
    },
  );
}

class const _FollowSheet({
  required final FollowsCubit cubit,
  required final int perfumeId,
  required final bool followed,
  required final FollowChoice before,
  required final List<int> sizes,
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

  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    final wrong = text.bodyMedium!.copyWith(color: AppColors.warning);
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        20,
        24,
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
          if (widget.sizes.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text(strings.sizes, style: text.bodySmall),
            const SizedBox(height: 2),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                for (final size in [null, ...widget.sizes])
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
          const SizedBox(height: 16),
          Text(strings.followTypes, style: text.bodySmall),
          const SizedBox(height: 2),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final type in OfferType.values)
                FilterChip(
                  showCheckmark: true,
                  checkmarkColor: AppColors.ink,
                  selectedColor: AppColors.paleJuice,
                  labelStyle: text.labelLarge,
                  label: Text(typeName(strings, type)),
                  selected: _types.contains(type),
                  onSelected: (chosen) => setState(
                    () => _types = chosen
                        ? {..._types, type}
                        : _types.difference({type}),
                  ),
                ),
            ],
          ),
          if (_checked && _types.isEmpty)
            Text(strings.typeMissing, style: wrong),
          const SizedBox(height: 16),
          Text(strings.followNote, style: text.bodySmall),
          if (_failed) ...[
            const SizedBox(height: 12),
            Semantics(
              liveRegion: true,
              child: Text(strings.notSaved, style: wrong),
            ),
          ],
          const SizedBox(height: 16),
          Wrap(
            spacing: 20,
            runSpacing: 8,
            crossAxisAlignment: .center,
            children: [
              FilledButton(
                onPressed: _busy ? null : _save,
                child: Text(widget.followed ? strings.save : strings.follow),
              ),
              if (widget.followed)
                TextButton(
                  onPressed: _busy
                      ? null
                      : () => _change(widget.cubit.remove(widget.perfumeId)),
                  child: Text(strings.unfollow),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
