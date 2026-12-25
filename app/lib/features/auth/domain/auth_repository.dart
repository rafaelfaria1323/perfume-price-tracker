/// The email or the password is wrong.
class const SignInRefused() implements Exception;

/// Accounts are added by the owner: there is no way to make one here.
abstract interface class AuthRepository {
  bool get signedIn;

  /// Whether someone is signed in, each time that changes.
  Stream<bool> get changes;

  /// Throws [SignInRefused] when the email or the password is wrong.
  Future<void> signIn(String email, String password);

  Future<void> signOut();
}
