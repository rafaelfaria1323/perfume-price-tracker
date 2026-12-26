import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/app_nav.dart';
import '../../../core/bottle.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../domain/follow.dart';
import 'follow_row.dart';
import 'follows_cubit.dart';

/// The followed perfumes, with their lowest price and target.
class const FollowingPage({super.key}) extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final cubit = context.read<FollowsCubit>();
    return Scaffold(
      bottomNavigationBar: const AppNav(.following),
      body: OnShow(
        onShow: () => unawaited(cubit.load()),
        child: SafeArea(
          child: EveryMinute(
            builder: (context) => BlocBuilder<FollowsCubit, FollowsState>(
              builder: (context, state) => ListView(
                padding: const EdgeInsets.only(bottom: 24),
                children: [
                  PageTitle(
                    strings.following,
                    note: state.follows.isEmpty
                        ? null
                        : '${strings.followingCount(state.follows.length)}. '
                              '${strings.withoutDeliveryAll}',
                  ),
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
                        drawing: const BottleDrawing(
                          liquid: AppColors.empty,
                          width: 92,
                        ),
                        text: strings.followingEmpty,
                        help: strings.followingEmptyHelp,
                        action: strings.findPerfumes,
                        onAction: () => context.go('/'),
                      ),
                    ],
                    FollowsState(:final follows) => [
                      for (final follow in reachedFirst(follows))
                        FollowRow(
                          follow,
                          onTap: () => context.go(
                            '/following/perfume/${follow.perfumeId}',
                          ),
                        ),
                    ],
                  },
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
