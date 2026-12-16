import Header from '@/components/Header';
import HomeContent from './HomeContent';
import HomeViewerLoader from './HomeViewerLoader';
import './legacy-home.css';

export default function HomePage() {
  return (
    <>
      <Header />
      <main className="page-shell">
        <HomeContent />
      </main>
      <HomeViewerLoader />
    </>
  );
}
