import { BrowserRouter, Routes, Route, Navigate, useSearchParams } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import ScanQr from "./pages/ScanQr.jsx";
import RegisterVehicle from "./pages/RegisterVehicle.jsx";
import { safeRedirect } from "./utils/redirect.js";

// Logged-in users don't need the login/register pages
const GuestOnly = ({ children }) => {
  const { isLoggedIn } = useAuth();
  const [params] = useSearchParams();
  return isLoggedIn ? <Navigate to={safeRedirect(params.get("redirect"))} replace /> : children;
};

// Only logged-in users can open these pages
const ProtectedRoute = ({ children }) => {
  const { isLoggedIn } = useAuth();
  return isLoggedIn ? children : <Navigate to="/login" replace />;
};

const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          {/* Opened by scanning a QR sticker; works with or without login */}
          <Route path="/q/:qrToken" element={<ScanQr />} />
          {/* Public vehicle form, no login */}
          <Route path="/register-vehicle" element={<RegisterVehicle />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
