import { BrowserRouter, Route, Routes } from "react-router-dom";
import { RacePage } from "./pages/RacePage";
import { TrainPage } from "./pages/TrainPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RacePage />} />
        <Route path="/train" element={<TrainPage />} />
      </Routes>
    </BrowserRouter>
  );
}
