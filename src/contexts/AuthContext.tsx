import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { ADMIN_EMAIL, auth, db } from '../firebase';
import { VolunteerProfile } from '../types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  volunteerProfile: VolunteerProfile | null;
  volunteerLoading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authReady: false,
  isAdmin: false,
  volunteerProfile: null,
  volunteerLoading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [volunteerProfile, setVolunteerProfile] = useState<VolunteerProfile | null>(null);
  const [volunteerLoading, setVolunteerLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Determine admin status (verified runtime email OR admins/{uid} doc)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setIsAdmin(false);
      return;
    }

    if (user.email === ADMIN_EMAIL) {
      setIsAdmin(true);
      return;
    }

    let cancelled = false;
    getDoc(doc(db, 'admins', user.uid))
      .then((snap) => {
        if (!cancelled) setIsAdmin(snap.exists());
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Live volunteer profile subscription for the signed-in user only
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setVolunteerProfile(null);
      setVolunteerLoading(false);
      return;
    }

    setVolunteerLoading(true);
    const ref = doc(db, 'volunteers', user.uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setVolunteerProfile(snap.data() as VolunteerProfile);
        } else {
          setVolunteerProfile(null);
        }
        setVolunteerLoading(false);
      },
      (err) => {
        if (err && 'code' in err && err.code === 'unavailable') {
          console.warn('Volunteer profile listener temporarily offline; will retry automatically.');
        } else {
          console.error('Volunteer profile listener error:', err);
        }
        setVolunteerProfile(null);
        setVolunteerLoading(false);
      }
    );

    return unsub;
  }, [authReady, user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        volunteerProfile,
        volunteerLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
