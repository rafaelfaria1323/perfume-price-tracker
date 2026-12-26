import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../features/alerts/presentation/alerts_cubit.dart';
import 'strings.dart';
import 'theme.dart';

/// The three places of the app, by their address.
enum AppPlace(final String path) {
  home('/'),
  following('/following'),
  alerts('/alerts'),
}

/// The bar at the bottom of every page. A perfume belongs to the place it was
/// opened from.
class const AppNav(
  final AppPlace place, {
  super.key,

  /// Tapping the place one is in already.
  final VoidCallback? onAgain,
}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final unread = context.select<AlertsCubit, int>(
      (alerts) => alerts.state.unread,
    );
    return DecoratedBox(
      // Over the bar, which paints its own white.
      position: .foreground,
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: AppColors.line)),
      ),
      child: NavigationBar(
        selectedIndex: place.index,
        onDestinationSelected: (index) {
          if (index == place.index && onAgain != null) return onAgain!();
          context.go(AppPlace.values[index].path);
        },
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            label: strings.home,
          ),
          NavigationDestination(
            icon: const Icon(Icons.favorite_border),
            label: strings.following,
          ),
          NavigationDestination(
            // Large text would hide the bell under its number.
            icon: MediaQuery.withClampedTextScaling(
              maxScaleFactor: 1.3,
              child: Badge.count(
                count: unread,
                isLabelVisible: unread > 0,
                backgroundColor: AppColors.warning,
                textColor: AppColors.page,
                child: const Icon(Icons.notifications_none),
              ),
            ),
            label: strings.alerts,
          ),
        ],
      ),
    );
  }
}
