import 'package:material_ui/material_ui.dart';

import '../../../core/bottle.dart';
import '../../../core/strings.dart';
import '../../../core/theme.dart';
import '../../../core/widgets.dart';
import '../domain/auth_repository.dart';

class const LoginPage({super.key, required final AuthRepository auth})
    extends StatefulWidget {
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  String? _problem;
  bool _signingIn = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  /// Once signed in, the router leaves this page by itself.
  Future<void> _signIn() async {
    if (_signingIn) return;
    final strings = context.strings;
    final email = _email.text.trim();
    if (email.isEmpty || _password.text.isEmpty) {
      setState(() => _problem = strings.signInMissing);
      return;
    }
    setState(() {
      _problem = null;
      _signingIn = true;
    });
    String? problem;
    try {
      await widget.auth.signIn(email, _password.text);
    } on SignInRefused {
      problem = strings.signInRefused;
    } on SignInBlocked {
      problem = strings.signInBlocked;
    } on Object {
      problem = strings.signInFailed;
    }
    if (!mounted) return;
    setState(() {
      _problem = problem;
      _signingIn = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final strings = context.strings;
    final text = Theme.of(context).textTheme;
    return Scaffold(
      backgroundColor: AppColors.lilac.tile,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: AutofillGroup(
                child: Column(
                  mainAxisSize: .min,
                  crossAxisAlignment: .stretch,
                  children: [
                    const BottleShelf(
                      liquids: [
                        AppColors.floral,
                        AppColors.fresh,
                        AppColors.amber,
                        AppColors.citrus,
                      ],
                    ),
                    const SizedBox(height: 28),
                    Semantics(
                      header: true,
                      child: LargeWords(
                        strings.appName,
                        style: text.headlineLarge,
                        most: 1.35,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(strings.loginIntro, style: text.bodyLarge),
                    const SizedBox(height: 24),
                    TextField(
                      controller: _email,
                      decoration: InputDecoration(labelText: strings.email),
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      autocorrect: false,
                      autofillHints: const [AutofillHints.username],
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _password,
                      decoration: InputDecoration(labelText: strings.password),
                      obscureText: true,
                      textInputAction: TextInputAction.done,
                      autofillHints: const [AutofillHints.password],
                      onSubmitted: (_) => _signIn(),
                    ),
                    if (_problem case final problem?) ...[
                      const SizedBox(height: 12),
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          problem,
                          style: text.bodyMedium!.copyWith(
                            color: AppColors.warning,
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _signingIn ? null : _signIn,
                      child: Text(strings.signIn),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
