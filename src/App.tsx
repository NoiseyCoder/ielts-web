import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/app/AppShell';
import { Spinner } from './components/design';
import { useSession } from './lib/session';
import { AuthScreen, OnboardingScreen, VerifyScreen } from './screens/auth';
import { CenterDetailScreen, CentersScreen } from './screens/centers';
import { CoachScreen } from './screens/coach';
import { CommunityScreen, PostDetailScreen } from './screens/community';
import { GoogleReturnScreen } from './screens/google-return';
import { HomeScreen } from './screens/home';
import { LearnScreen, LessonScreen } from './screens/learn';
import { NotFoundScreen } from './screens/not-found';
import { PracticeScreen, PracticeTestScreen } from './screens/practice';
import { ProfileScreen } from './screens/profile';
import { ProgressScreen } from './screens/progress';

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bone">
      <div className="flex items-center gap-3 text-sm text-muted">
        <Spinner />
        Opening your workbook…
      </div>
    </div>
  );
}

function RequireUser({ children }: { children: React.ReactNode }) {
  const { user, loading } = useSession();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

function AuthGate() {
  const { user, loading } = useSession();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to={user.examDate ? '/' : '/onboarding'} replace />;
  return <AuthScreen />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/auth" element={<AuthGate />} />
      <Route path="/auth/login" element={<AuthGate />} />
      <Route path="/auth/register" element={<AuthGate />} />
      <Route path="/auth/google/return" element={<GoogleReturnScreen />} />
      <Route path="/auth/verify" element={<RequireUser><VerifyScreen /></RequireUser>} />
      <Route path="/onboarding" element={<RequireUser><OnboardingScreen /></RequireUser>} />
      <Route element={<RequireUser><AppShell /></RequireUser>}>
        <Route index element={<HomeScreen />} />
        <Route path="/community" element={<CommunityScreen />} />
        <Route path="/community/:id" element={<PostDetailScreen />} />
        <Route path="/practice" element={<PracticeScreen />} />
        <Route path="/practice/test/:id" element={<PracticeTestScreen />} />
        <Route path="/learn" element={<LearnScreen />} />
        <Route path="/learn/:id" element={<LessonScreen />} />
        <Route path="/centers" element={<CentersScreen />} />
        <Route path="/centers/:id" element={<CenterDetailScreen />} />
        <Route path="/progress" element={<ProgressScreen />} />
        <Route path="/profile" element={<ProfileScreen />} />
        <Route path="/coach" element={<CoachScreen />} />
        <Route path="*" element={<NotFoundScreen />} />
      </Route>
    </Routes>
  );
}
