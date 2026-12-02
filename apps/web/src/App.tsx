import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./lib/auth";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { ModulePlaceholder } from "./pages/ModulePlaceholder";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route
              path="properties/*"
              element={<ModulePlaceholder title="Propiedades" />}
            />
            <Route
              path="payments"
              element={<ModulePlaceholder title="Pagos" />}
            />
            <Route
              path="expenses"
              element={<ModulePlaceholder title="Gastos" />}
            />
            <Route
              path="users"
              element={<ModulePlaceholder title="Usuarios" />}
            />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}