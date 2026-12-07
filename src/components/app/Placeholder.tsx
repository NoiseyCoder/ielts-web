import type { ReactNode } from 'react';
import { PageHeader, Screen } from '../app/AppShell';
import { Card } from '../design';

export function Placeholder({ title, note, children }: { title: string; note: string; children?: ReactNode }) {
  return (
    <Screen>
      <PageHeader title={title} subtitle="This screen is being wired to the live contract." />
      <Card>
        <p className="text-sm text-muted">{note}</p>
        {children}
      </Card>
    </Screen>
  );
}
