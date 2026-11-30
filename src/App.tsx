import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider } from "./context/AppContext";
import { LandingPage } from "./pages/LandingPage";
import { StudentLoginPage } from "./pages/StudentLoginPage";
import { StudentDashboardPage } from "./pages/StudentDashboardPage";
import { StaffLoginPage } from "./pages/StaffLoginPage";
import { AboutPage } from "./pages/AboutPage";

const ExamRoomPage = lazy(() =>
  import("./pages/ExamRoomPage").then((m) => ({ default: m.ExamRoomPage }))
);
const DesignSystemPage = lazy(() =>
  import("./pages/DesignSystemPage").then((m) => ({ default: m.DesignSystemPage }))
);
const AdminLayout = lazy(() =>
  import("./pages/admin/AdminLayout").then((m) => ({ default: m.AdminLayout }))
);
const OverviewPage = lazy(() =>
  import("./pages/admin/OverviewPage").then((m) => ({ default: m.OverviewPage }))
);
const StudentsPage = lazy(() =>
  import("./pages/admin/StudentsPage").then((m) => ({ default: m.StudentsPage }))
);
const RoomsPage = lazy(() =>
  import("./pages/admin/RoomsPage").then((m) => ({ default: m.RoomsPage }))
);
const CardsPage = lazy(() =>
  import("./pages/admin/CardsPage").then((m) => ({ default: m.CardsPage }))
);
const ReportsPage = lazy(() =>
  import("./pages/admin/ReportsPage").then((m) => ({ default: m.ReportsPage }))
);
const ExamsPage = lazy(() =>
  import("./pages/admin/ExamsPage").then((m) => ({ default: m.ExamsPage }))
);
const QuestionsPage = lazy(() =>
  import("./pages/admin/QuestionsPage").then((m) => ({ default: m.QuestionsPage }))
);
const ScoresPage = lazy(() =>
  import("./pages/admin/ScoresPage").then((m) => ({ default: m.ScoresPage }))
);
const AnalysisPage = lazy(() =>
  import("./pages/admin/AnalysisPage").then((m) => ({ default: m.AnalysisPage }))
);
const ViolationsPage = lazy(() =>
  import("./pages/admin/ViolationsPage").then((m) => ({ default: m.ViolationsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/admin/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

function RouteFallback() {
  return (
    <div className="min-h-screen bg-bg flex items-center justify-center p-4">
      <div className="mac-window px-6 py-4 text-sm font-medium text-text-muted">
        Memuat halaman...
      </div>
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<StudentLoginPage />} />
            <Route path="/student" element={<StudentDashboardPage />} />
            <Route path="/student/exam/:examId" element={<ExamRoomPage />} />
            <Route path="/admin-login" element={<StaffLoginPage />} />
            <Route path="/admin/login" element={<Navigate to="/admin-login" replace />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/design" element={<DesignSystemPage />} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="students" element={<StudentsPage />} />
              <Route path="rooms" element={<RoomsPage />} />
              <Route path="cards" element={<CardsPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="exams" element={<ExamsPage />} />
              <Route path="exams/:examId/questions" element={<QuestionsPage />} />
              <Route path="scores" element={<ScoresPage />} />
              <Route path="analysis" element={<AnalysisPage />} />
              <Route path="violations" element={<ViolationsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </HashRouter>
    </AppProvider>
  );
}

export default App;
