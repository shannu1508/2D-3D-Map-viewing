import React from "react";
import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import Map3dViewing from "./pages/Map3dViewing";
import DroneMapping from "./pages/DroneMapping";
function App() {
  return (
    <Router>
      <div>
        <nav>
          <ul>
            <li>
              <Link to="/">Home</Link>
            </li>
            <li>
              <Link to="/map3dviewing">Map 3D Viewing</Link>
            </li>
            <li>
              <Link to="/droneMappingInterface">Drone Mapping Interface</Link>
            </li>
          </ul>
        </nav>

        {/* React Router v6 requires Routes wrapper */}
        <Routes>
          <Route path="/" element={<div>Home</div>} />
          <Route path="/map3dviewing" element={<Map3dViewing />} />
          <Route path="/droneMappingInterface" element={<DroneMapping />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;