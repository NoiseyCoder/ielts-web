import { PracticeCatalog } from '../features/practice/PracticeCatalog';
import { PracticePlayer } from '../features/practice/PracticePlayer';

export function PracticeScreen() {
  return <PracticeCatalog />;
}

export function PracticeTestScreen() {
  return <PracticePlayer />;
}
