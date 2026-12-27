import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";

import ProtectedRoute from "./components/ProtectedRoute";
import Landing from "./pages/Landing";

const DashboardLayout = lazy(() => import("./components/DashboardLayout"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const DashboardHome = lazy(() => import("./pages/DashboardHome"));
const Analyze = lazy(() => import("./pages/Analyze"));
const Jobs = lazy(() => import("./pages/Jobs"));
const History = lazy(() => import("./pages/History"));

const MotionDiv = motion.div;

const PageWrapper = ({ children }) => (
  <MotionDiv
    initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
    exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
  >
    {children}
  </MotionDiv>
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center p-8 text-sm font-medium text-[#5C5C62]">
      Loading workspace…
    </div>
  );
}

function AppRoutes() {
  const location = useLocation();

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<PageWrapper><Landing /></PageWrapper>} />

          <Route path="/login" element={<PageWrapper><Login /></PageWrapper>} />
          <Route path="/register" element={<PageWrapper><Register /></PageWrapper>} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<PageWrapper><DashboardHome /></PageWrapper>} />
            <Route path="/jobs" element={<PageWrapper><Jobs /></PageWrapper>} />
            <Route path="/analyze" element={<PageWrapper><Analyze /></PageWrapper>} />
            <Route path="/history" element={<PageWrapper><History /></PageWrapper>} />
          </Route>
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
