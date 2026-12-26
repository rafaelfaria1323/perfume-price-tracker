import 'dart:math';

import 'package:clock/clock.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/bottle.dart';
import '../../../core/formatters.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../domain/offer.dart';
import 'offer_text.dart';

/// Each type on sale, drawn on a shelf over its lowest price. A tap shows only
/// that type below, and another tap every type again; several can be on.
class const TypeShelf({
  super.key,

  /// The cheapest of each type, cheapest first.
  required final List<Offer> shelf,
  required final Set<OfferType> chosen,

  /// The size chosen under the shelf; every other price says its own.
  required final int? sizeMl,
  required final Liquid liquid,

  /// No shop sells it.
  required final bool empty,
  required final ValueChanged<OfferType> onChosen,
}) extends StatelessWidget {
  static const _drawing = 58.0;
  static final _top = BottleDrawing.heightFor(_drawing) + 4;

  /// Of the tick before a chosen type's name.
  static const _tick = 18.0;

  @override
  Widget build(BuildContext context) {
    if (shelf.isEmpty) {
      return _onShelf(
        Center(
          heightFactor: 1,
          child: _standing(.bottle, empty ? AppColors.empty : liquid),
        ),
      );
    }
    // The oldest: every price here was checked then or later.
    final oldest = shelf
        .map((offer) => offer.checkedAt)
        .reduce((a, b) => a.isBefore(b) ? a : b);
    return LayoutBuilder(
      builder: (context, constraints) {
        final each = (min(640, constraints.maxWidth) - 24) / shelf.length;
        final fits = _fit(context, each);
        return Column(
          crossAxisAlignment: .stretch,
          children: [
            if (fits) _columns(context) else _rows(context),
            const SizedBox(height: 8),
            PageWidth(
              child: SizedBox(
                width: double.infinity,
                child: Text(
                  '${context.strings.withoutDelivery}. '
                  '${checkedText(context.strings, oldest, clock.now())}',
                  style: Theme.of(context).textTheme.bodySmall,
                  textAlign: fits ? .center : .start,
                ),
              ),
            ),
            const SizedBox(height: 4),
          ],
        );
      },
    );
  }

  /// What is written under a drawing.
  List<({String text, TextStyle style})> _words(
    BuildContext context,
    Offer offer,
  ) {
    final strings = context.strings;
    final theme = Theme.of(context).textTheme;
    final strong = theme.labelMedium!;
    return [
      (
        text: Formatters.price(offer.priceCents, context.language),
        style: offer.inStock
            ? theme.titleMedium!
            : theme.titleMedium!.copyWith(
                fontWeight: FontWeight.w400,
                color: AppColors.quietInk,
              ),
      ),
      if (offer.sizeMl == null || offer.sizeMl != sizeMl)
        (text: sizeName(strings, offer.sizeMl), style: theme.bodySmall!),
      if (!offer.inStock)
        (text: strings.outOfStock, style: strong)
      else if (offer.preOrder)
        (text: strings.preOrder, style: strong),
      if (offer == shelf.first && offer.inStock && shelf.length > 1)
        (text: strings.cheapest, style: strong),
    ];
  }

  TextStyle _nameStyle(BuildContext context, {required bool on}) =>
      Theme.of(context).textTheme.bodySmall!.copyWith(
        color: AppColors.ink,
        fontWeight: on ? FontWeight.w600 : null,
      );

  /// Whether no word, nor price, is wider than its column.
  bool _fit(BuildContext context, double column) {
    double width(String word, TextStyle style) {
      final painter = TextPainter(
        text: TextSpan(text: word, style: style),
        textDirection: TextDirection.ltr,
        textScaler: MediaQuery.textScalerOf(context),
      )..layout();
      final width = painter.width;
      painter.dispose();
      return width;
    }

    // The outline and the room around the words.
    final room = column - 12;
    return shelf.every((offer) {
      final name = typeName(context.strings, offer.type);
      return width(name, _nameStyle(context, on: true)) + _tick <= room &&
          _words(context, offer).every(
            (words) => words.text
                .split(' ')
                .every((word) => width(word, words.style) <= room),
          );
    });
  }

  Widget _standing(OfferType type, Liquid liquid) => SizedBox(
    height: _top,
    child: Align(
      alignment: Alignment.bottomCenter,
      child: BottleDrawing(type: type, liquid: liquid, width: _drawing),
    ),
  );

  /// The colour of the scent down to the shelf, and white under it.
  Widget _onShelf(Widget child) => Stack(
    children: [
      Positioned(
        top: 0,
        left: 0,
        right: 0,
        height: _top,
        child: ColoredBox(color: liquid.tile),
      ),
      Positioned(top: _top, left: 0, right: 0, child: const ShelfLine()),
      Padding(
        padding: const EdgeInsets.only(bottom: ShelfLine.height),
        child: Material(type: MaterialType.transparency, child: child),
      ),
    ],
  );

  Widget _columns(BuildContext context) => _onShelf(
    PageWidth(
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Row(
        crossAxisAlignment: .start,
        children: [
          for (final offer in shelf)
            Expanded(
              child: _button(
                offer,
                Column(
                  children: [
                    _standing(offer.type, _liquidOf(offer)),
                    const SizedBox(height: ShelfLine.height + 6),
                    _outlined(
                      offer,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 4,
                        vertical: 5,
                      ),
                      child: _labels(context, offer, centred: true),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    ),
  );

  Widget _rows(BuildContext context) => Material(
    color: liquid.tile,
    child: Column(
      children: [
        for (final offer in shelf) ...[
          const Divider(color: AppColors.grip),
          _button(
            offer,
            PageWidth(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              child: _outlined(
                offer,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                child: Row(
                  children: [
                    BottleDrawing(
                      type: offer.type,
                      liquid: _liquidOf(offer),
                      width: 52,
                    ),
                    const SizedBox(width: 16),
                    Expanded(child: _labels(context, offer, centred: false)),
                  ],
                ),
              ),
            ),
          ),
        ],
      ],
    ),
  );

  Liquid _liquidOf(Offer offer) => offer.inStock ? liquid : AppColors.soldOut;

  Widget _labels(BuildContext context, Offer offer, {required bool centred}) {
    final on = chosen.contains(offer.type);
    final align = centred ? TextAlign.center : TextAlign.start;
    return Column(
      crossAxisAlignment: centred ? .center : .start,
      children: [
        Row(
          mainAxisSize: .min,
          children: [
            if (on)
              const SizedBox(width: _tick, child: Icon(Icons.check, size: 16)),
            Flexible(
              child: Text(
                typeName(context.strings, offer.type),
                style: _nameStyle(context, on: on),
              ),
            ),
          ],
        ),
        for (final (:text, :style) in _words(context, offer))
          Text(text, style: style, textAlign: align),
      ],
    );
  }

  Widget _outlined(
    Offer offer, {
    required EdgeInsets padding,
    required Widget child,
  }) => Container(
    width: double.infinity,
    padding: padding,
    decoration: BoxDecoration(
      border: Border.all(
        color: chosen.contains(offer.type) ? AppColors.ink : Colors.transparent,
        width: 2,
      ),
      borderRadius: const BorderRadius.all(Radius.circular(10)),
    ),
    child: child,
  );

  /// The whole column. Nothing to choose with one type.
  Widget _button(Offer offer, Widget child) =>
      shelf.length < 2 && chosen.isEmpty
      ? MergeSemantics(child: child)
      : MergeSemantics(
          child: Semantics(
            button: true,
            selected: chosen.contains(offer.type),
            child: InkWell(onTap: () => onChosen(offer.type), child: child),
          ),
        );
}
