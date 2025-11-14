import React from "react";
import ChatPage from "./pages/ChatPage";
import { BrowserRouter, Route, Routes } from "react-router-dom"
import SupportDashboard from './pages/SupportDashboard';
import { useAuth } from "./hooks/useAuth";

function App() {
  useAuth();

  return (
    <div className="h-screen w-full">
      <BrowserRouter>
        <Routes>
          <Route path="/support-dashboard" element={<SupportDashboard />} />
          <Route path="/chat" element={<ChatPage />} />
        </Routes>
      </BrowserRouter>

    </div >
  );
}

export default App;
