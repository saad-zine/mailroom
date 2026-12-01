import { useEffect, useState } from 'react';
import { api } from './lib/api';
import { Sidebar, MobileTabs } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Review } from './views/Review';
import { KnowledgeBase } from './views/KnowledgeBase';
import { Activity } from './views/Activity';
import { Settings } from './views/Settings';
import { Auth } from './components/Auth';
import { isDemoSignedIn, signOutDemo } from './lib/demoAuth';
import { storeToken, supabase } from './lib/supabase';

export type View = 'review' | 'knowledge' | 'activity' | 'settings';

export default function App() {
  const [view, setView] = useState<View>('review');
  const [signedIn, setSignedIn] = useState(isDemoSignedIn);
  const [authChecked, setAuthChecked] = useState(() => !supabase || isDemoSignedIn());
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      storeToken(session?.access_token ?? null);
      setSignedIn(Boolean(session));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      storeToken(data.session?.access_token ?? null);
      setSignedIn(Boolean(data.session));
      setAuthChecked(true);
    });
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    api
      .me()
      .then((profile) => setEmail(profile.email))
      .catch(() => setEmail(null));
  }, [signedIn]);

  const signOut = async () => {
    signOutDemo();
    if (supabase) await supabase.auth.signOut();
    storeToken(null);
    window.location.assign('/');
  };

  if (!authChecked) return <div className="h-full bg-canvas" />;
  if (!signedIn) return <Auth onSignedIn={() => setSignedIn(true)} />;

  return (
    <div className="flex h-full flex-col bg-canvas">
      <TopBar email={email} onNavigate={setView} onSignOut={() => void signOut()} />

      <div className="flex min-h-0 flex-1">
        <Sidebar view={view} onNavigate={setView} />

        <main className="flex min-w-0 flex-1 flex-col">
          <MobileTabs view={view} onNavigate={setView} />

          <div className="min-h-0 flex-1 overflow-hidden">
            {view === 'review' ? (
              <Review />
            ) : (
              <div className="h-full overflow-y-auto">
                {view === 'knowledge' && <KnowledgeBase />}
                {view === 'activity' && <Activity onOpenReview={() => setView('review')} />}
                {view === 'settings' && <Settings onSignOut={signOut} />}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
