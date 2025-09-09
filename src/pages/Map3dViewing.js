import React, { useState, useEffect } from 'react';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import {
  Ion,
  Viewer,
  createWorldTerrainAsync,
  createWorldImageryAsync,
  IonWorldImageryStyle,
  Cesium3DTileset,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  Cartesian3,
  Cartographic,
  Color,
} from 'cesium';

// ✅ Tell Cesium where to find static assets
window.CESIUM_BASE_URL = '/cesium';

const CESIUM_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJjNGE1YzUzMS0wMzViLTRjNDUtOTQ2ZS1kMzM0ZGUxMDA4ODUiLCJpZCI6MzA4MTM3LCJpYXQiOjE3NDg3NTEzNDZ9.-3WogVRxgjGomDit6gGDpfyerKvbwYwg4dbscLokz18';

const ASSET_ID = 3425353;

function Map3dViewing() {
  const [viewer, setViewer] = useState(null);
  const [handler, setHandler] = useState(null);
  const [activeMode, setActiveMode] = useState(null);
  const [positions, setPositions] = useState([]);
  const [tempEntities, setTempEntities] = useState([]);

  useEffect(() => {
    async function initViewer() {
      Ion.defaultAccessToken = CESIUM_TOKEN;

      // ✅ terrain
      const terrainProvider = await createWorldTerrainAsync();

      // ✅ create viewer
      const cesiumViewer = new Viewer('cesiumContainer', {
        terrainProvider,
        animation: false,
        timeline: false,
        baseLayerPicker: false,
      });

      // ✅ imagery (satellite)
      const imageryProvider = await createWorldImageryAsync({
        style: IonWorldImageryStyle.AERIAL,
      });
      cesiumViewer.imageryLayers.addImageryProvider(imageryProvider);

      setViewer(cesiumViewer);

      const screenHandler = new ScreenSpaceEventHandler(
        cesiumViewer.scene.canvas
      );
      setHandler(screenHandler);

      // ✅ load 3D Tileset
      try {
        const tileset = await Cesium3DTileset.fromIonAssetId(ASSET_ID);
        cesiumViewer.scene.primitives.add(tileset);
        await tileset.readyPromise;
        cesiumViewer.zoomTo(tileset);
      } catch (err) {
        console.error('Error loading tileset:', err);
      }
    }

    initViewer();

    return () => {
      if (viewer && !viewer.isDestroyed()) {
        viewer.destroy();
      }
    };
  }, []);

  useEffect(() => {
    if (!handler || !viewer) return;

    // Left click → add point
    handler.setInputAction((click) => {
      if (!activeMode) return;
      const cartesian = viewer.scene.pickPosition(click.position);
      if (cartesian) {
        setPositions((prev) => [...prev, cartesian]);
        const point = viewer.entities.add({
          position: cartesian,
          point: { pixelSize: 8, color: Color.RED },
        });
        setTempEntities((prev) => [...prev, point]);
      }
    }, ScreenSpaceEventType.LEFT_CLICK);

    // Right click → finish
    handler.setInputAction(() => {
      if (!activeMode || positions.length < 2) return;

      if (activeMode === 'area' && positions.length >= 3) {
        const polygonEntity = viewer.entities.add({
          polygon: {
            hierarchy: positions,
            material: Color.YELLOW.withAlpha(0.4),
          },
        });
        setTempEntities((prev) => [...prev, polygonEntity]);

        const area = computeArea(positions);
        const perimeter = computeDistance(positions, true);
        alert(
          `Area: ${area.toFixed(2)} m²\nPerimeter: ${perimeter.toFixed(2)} m`
        );
      }

      if (activeMode === 'distance') {
        const polylineEntity = viewer.entities.add({
          polyline: {
            positions,
            width: 3,
            material: Color.CYAN,
          },
        });
        setTempEntities((prev) => [...prev, polylineEntity]);

        const length = computeDistance(positions, false);
        alert(`Total Distance: ${length.toFixed(2)} m`);
      }

      reset(false); // clear positions but keep drawn shapes
    }, ScreenSpaceEventType.RIGHT_CLICK);
  }, [handler, viewer, activeMode, positions]);

  // --- helper funcs ---
  const computeArea = (positions) => {
    const ellipsoid = viewer.scene.globe.ellipsoid;
    const coords = positions.map((c) =>
      Cartographic.fromCartesian(c, ellipsoid)
    );
    let area = 0;
    for (let i = 0; i < coords.length; i++) {
      let j = (i + 1) % coords.length;
      area +=
        (coords[j].longitude - coords[i].longitude) *
        (2 + Math.sin(coords[i].latitude) + Math.sin(coords[j].latitude));
    }
    return Math.abs((area * Math.pow(ellipsoid.maximumRadius, 2)) / 2.0);
  };

  const computeDistance = (positions, closed) => {
    let total = 0;
    for (let i = 0; i < positions.length - 1; i++) {
      total += Cartesian3.distance(positions[i], positions[i + 1]);
    }
    if (closed) {
      total += Cartesian3.distance(
        positions[positions.length - 1],
        positions[0]
      );
    }
    return total;
  };

  const reset = (clearEntities = true) => {
    setPositions([]);
    setActiveMode(null);
    if (clearEntities && viewer) {
      tempEntities.forEach((e) => viewer.entities.remove(e));
    }
    setTempEntities([]);
  };

  // --- toolbar handlers ---
  const handleMeasureArea = () => {
    reset();
    setActiveMode('area');
    alert('Left click to add points, Right click to finish polygon.');
  };

  const handleMeasureDistance = () => {
    reset();
    setActiveMode('distance');
    alert('Left click to add points, Right click to finish line.');
  };

  const handleClear = () => {
    reset();
  };

  return (
    <div>
      <div id="cesiumContainer" style={{ width: '100%', height: '100vh' }} />
      <div
        id="toolbar"
        style={{
          position: 'absolute',
          top: '10px',
          left: '10px',
          background: 'rgba(42,42,42,0.8)',
          padding: '10px',
          borderRadius: '8px',
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <button onClick={handleMeasureArea}>Measure Area</button>
        <button onClick={handleMeasureDistance}>Measure Distance</button>
        <button onClick={handleClear}>Clear</button>
      </div>
    </div>
  );
}

export default Map3dViewing;