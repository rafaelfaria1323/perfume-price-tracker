import 'package:supabase_flutter/supabase_flutter.dart';

import '../domain/auth_repository.dart';

class const SupabaseAuthRepository(final SupabaseClient _client)
    implements AuthRepository {
  @override
  bool get signedIn => _client.auth.currentSession != null;

  @override
  Stream<bool> get changes =>
      _client.auth.onAuthStateChange.map((change) => change.session != null);

  @override
  Future<void> signIn(String email, String password) async {
    try {
      await _client.auth.signInWithPassword(email: email, password: password);
    } on AuthApiException catch (error) {
      if (error.code == 'invalid_credentials') throw const SignInRefused();
      throw const SignInBlocked();
    }
  }

  @override
  Future<void> signOut() => _client.auth.signOut(scope: SignOutScope.local);
}
