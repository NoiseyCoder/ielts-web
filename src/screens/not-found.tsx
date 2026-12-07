import { Screen } from '../components/app/AppShell';
import { Button, EmptyState } from '../components/design';
import { useNavigate } from 'react-router-dom';

export function NotFoundScreen() {
  const navigate = useNavigate();
  return (
    <Screen>
      <EmptyState
        title="This page is not in the workbook"
        description="The link may be old, or the page may have moved."
        action={<Button onClick={() => navigate('/')}>Back to Home</Button>}
      />
    </Screen>
  );
}
