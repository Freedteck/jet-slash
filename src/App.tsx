import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ArcadeRoute } from './routes/ArcadeRoute';
import { LeaderboardRoute } from './routes/LeaderboardRoute';
import { PilotCardRoute } from './routes/PilotCardRoute';
import { StaffRoute } from './routes/StaffRoute';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ArcadeRoute />} />
        <Route path="/card" element={<PilotCardRoute />} />
        <Route path="/leaderboard" element={<LeaderboardRoute />} />
        <Route path="/staff" element={<StaffRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
