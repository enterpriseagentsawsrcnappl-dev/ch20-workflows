import { Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { OverviewPage } from './pages/OverviewPage';
import { ApiReferencePage } from './pages/ApiReferencePage';
import { GlossaryPage } from './pages/knowledge/GlossaryPage';
import { AboutPage } from './pages/knowledge/AboutPage';
import { ToolsFrameworksPage } from './pages/knowledge/ToolsFrameworksPage';
import { CodeExplainerPage } from './pages/knowledge/CodeExplainerPage';
import { LearnPage } from './pages/learn/LearnPage';
import { NotFoundPage } from './pages/NotFoundPage';

/** Route table. Each left-menu item in AppShell maps to one page here. */
export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="api" element={<ApiReferencePage />} />
        <Route path="kb/glossary" element={<GlossaryPage />} />
        <Route path="kb/about" element={<AboutPage />} />
        <Route path="kb/tools" element={<ToolsFrameworksPage />} />
        <Route path="kb/code" element={<CodeExplainerPage />} />
        <Route path="learn" element={<LearnPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
