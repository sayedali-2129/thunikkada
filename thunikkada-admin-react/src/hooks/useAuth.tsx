import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
  type AuthError,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { AppUser } from '../types';

function authErrorMessage(err: unknown): string {
  const code = (err as AuthError)?.code;
  switch (code) {
    case 'auth/invalid-email':
      return 'Invalid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Try again later.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and Firebase config.';
    case 'auth/api-key-not-valid':
    case 'auth/invalid-api-key':
      return 'Firebase is not configured. Add real keys to .env.local.';
    default:
      return 'Sign-in failed. Please try again.';
  }
}

interface AuthState {
  user: User | null;
  adminUser: AppUser | null;
  loading: boolean;
  error: string | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [adminUser, setAdminUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setAdminUser(null);
        setLoading(false);
        return;
      }

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);

        if (!snap.exists()) {
          await firebaseSignOut(auth);
          setUser(null);
          setAdminUser(null);
          setError('Access Denied — no admin account found for this user.');
          setLoading(false);
          return;
        }

        const data = snap.data() as AppUser;
        if (data.role !== 'admin' && data.role !== 'superadmin') {
          await firebaseSignOut(auth);
          setUser(null);
          setAdminUser(null);
          setError('Access Denied — you do not have admin privileges.');
          setLoading(false);
          return;
        }

        setUser(firebaseUser);
        setAdminUser({ ...data, id: snap.id });
        setError(null);
      } catch (err) {
        console.error('Admin role check failed:', err);
        await firebaseSignOut(auth);
        setUser(null);
        setAdminUser(null);
        setError('Access Denied — unable to verify admin role.');
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setError(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      console.error('Email sign-in failed:', err);
      setError(authErrorMessage(err));
      setLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      setUser(null);
      setAdminUser(null);
    } catch (err) {
      console.error('Sign-out failed:', err);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo(
    () => ({
      user,
      adminUser,
      loading,
      error,
      signInWithEmail,
      signOut,
      clearError,
    }),
    [user, adminUser, loading, error, signInWithEmail, signOut, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
