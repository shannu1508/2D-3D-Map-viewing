import React, { useState, useEffect, useRef } from 'react';
import styles from '../styles/DroneMappingInterface.module.css';


const DroneMapping = () => {
  // State management
  const [currentUnit, setCurrentUnit] = useState('meters');
  const [currentTool, setCurrentTool] = useState(null);
  const [measurements, setMeasurements] = useState({
    area: '-',
    perimeter: '-',
    distance: '-',
    featureCount: 0
  });
  const [coordinates, setCoordinates] = useState({
    current: 'Click on map to view coordinates',
    center: '83.468740, 17.983070'
  });
  const [statusInfo, setStatusInfo] = useState({
    coords: 'Ready',
    zoom: 'Zoom: 12',
    scale: 'Scale: 1:1,000'
  });
  const [expandedSections, setExpandedSections] = useState({
    drawing: true,
    measurement: true,
    coordinates: true,
    layers: true
  });
  const [activeLayer, setActiveLayer] = useState('drone');
  const [showBufferPanel, setShowBufferPanel] = useState(false);
  const [bufferSettings, setBufferSettings] = useState({
    distance: 100,
    unit: 'meters'
  });
  const [showMeasurements, setShowMeasurements] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);

  // Refs
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const drawRef = useRef(null);
  const utm44nRef = useRef(null);

  // Unit conversion factors
  const unitFactors = {
    meters: 1,
    kilometers: 1000,
    feet: 0.3048,
    miles: 1609.34,
    acres: 4046.86,
    hectares: 10000
  };

  // Load external scripts
  const loadScript = (src) => {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  };

  const loadCSS = (href) => {
    return new Promise((resolve) => {
      if (document.querySelector(`link[href="${href}"]`)) {
        resolve();
        return;
      }
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = resolve;
      document.head.appendChild(link);
    });
  };

  // Initialize map
  useEffect(() => {
    if (!mapRef.current) return;

    const loadDependencies = async () => {
      try {
        // Load Font Awesome
        await loadCSS('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css');
        
        // Load MapLibre GL JS
        if (!window.maplibregl) {
          await loadScript('https://unpkg.com/maplibre-gl@2.4.0/dist/maplibre-gl.js');
          await loadCSS('https://unpkg.com/maplibre-gl@2.4.0/dist/maplibre-gl.css');
        }

        // Load Turf.js
        if (!window.turf) {
          await loadScript('https://cdn.jsdelivr.net/npm/@turf/turf@6.5.0/turf.min.js');
        }

        // Load MapboxDraw
        if (!window.MapboxDraw) {
          await loadScript('https://cdnjs.cloudflare.com/ajax/libs/mapbox-gl-draw/1.4.0/mapbox-gl-draw.js');
          await loadCSS('https://cdnjs.cloudflare.com/ajax/libs/mapbox-gl-draw/1.4.0/mapbox-gl-draw.css');
        }

        // Load Proj4
        if (!window.proj4) {
          await loadScript('https://cdnjs.cloudflare.com/ajax/libs/proj4js/2.9.1/proj4.js');
        }

        initializeMap();
      } catch (error) {
        console.error('Failed to load dependencies:', error);
      }
    };

    loadDependencies();
  }, []);

  const initializeMap = () => {
    // Define UTM projection
    window.proj4.defs("EPSG:32644", "+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs");
    utm44nRef.current = window.proj4("EPSG:4326", "EPSG:32644");

    const mapStyle = {
      version: 8,
      sources: {
        'droneRaster': {
          type: "raster",
          tiles: [
            "https://ratser-zoom-0-20.s3.ap-south-1.amazonaws.com/test3/{z}/{x}/{y}.png"
          ],
          tileSize: 512,
        },
        'osm': {
          type: 'raster',
          tiles: ['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors'
        }
      },
      layers: [
        {
          id: 'droneRasterLayer',
          type: 'raster',
          source: 'droneRaster',
          minzoom: 0,
          maxzoom: 24
        },
        {
          id: 'osm-layer',
          type: 'raster',
          source: 'osm',
          minzoom: 0,
          maxzoom: 24,
          layout: {
            visibility: 'none'
          }
        }
      ]
    };

    const map = new window.maplibregl.Map({
      container: mapRef.current,
      style: mapStyle,
      center: [83.0594, 17.7452],
      zoom: 14,
      minZoom: 0,
      maxZoom: 22
    });

    // Add controls
    map.addControl(new window.maplibregl.NavigationControl(), 'top-right');
    map.addControl(new window.maplibregl.FullscreenControl(), 'top-right');
    map.addControl(new window.maplibregl.ScaleControl({ maxWidth: 100, unit: "metric" }), 'bottom-left');

    // Initialize draw controls
    const draw = new window.MapboxDraw({
      displayControlsDefault: false,
      controls: {
        point: true,
        line_string: true,
        polygon: true,
        trash: true
      },
      defaultMode: 'simple_select'
    });

    map.addControl(draw);

    // Map event listeners
    map.on('load', () => {
      updateMeasurements(draw);
      handleLayerChange('drone');
    });

    map.on('mousemove', (e) => {
      const coords = formatUTM(e.lngLat);
      setStatusInfo(prev => ({ ...prev, coords }));
    });

    map.on('click', (e) => {
      const coords = formatUTM(e.lngLat);
      setCoordinates(prev => ({ ...prev, current: coords }));
    });

    map.on('move', () => {
      const center = map.getCenter();
      const centerCoords = formatUTM(center);
      setCoordinates(prev => ({ ...prev, center: centerCoords }));
    });

    map.on('zoom', () => {
      const zoom = Math.round(map.getZoom());
      setStatusInfo(prev => ({ ...prev, zoom: `Zoom: ${zoom}` }));
    });

    // Draw event listeners
    map.on('draw.create', () => updateMeasurements(draw));
    map.on('draw.update', () => updateMeasurements(draw));
    map.on('draw.delete', () => updateMeasurements(draw));
    map.on('draw.selectionchange', () => updateMeasurements(draw));

    // Error handling
    map.on('error', (e) => {
      console.error('Map error:', e.error);
    });

    mapInstanceRef.current = map;
    drawRef.current = draw;
  };

  const formatUTM = (coords) => {
    try {
      if (utm44nRef.current) {
        const [easting, northing] = utm44nRef.current.forward([coords.lng, coords.lat]);
        return `Easting: ${easting.toFixed(2)}, Northing: ${northing.toFixed(2)} (UTM 44N)`;
      }
    } catch (error) {
      console.error('UTM conversion error:', error);
    }
    return `${coords.lng.toFixed(6)}, ${coords.lat.toFixed(6)}`;
  };

  const updateMeasurements = (draw) => {
    if (!draw || !window.turf) return;
    
    const selectedFeatures = draw.getSelected();
    let totalArea = 0;
    let totalDistance = 0;
    let totalPerimeter = 0;

    if (selectedFeatures.features.length > 0) {
      selectedFeatures.features.forEach(feature => {
        if (feature.geometry.type === 'Polygon') {
          const area = window.turf.area(feature);
          totalArea += area;

          const perimeter = window.turf.length(window.turf.polygonToLine(feature), { units: 'meters' }) * 1000;
          totalPerimeter += perimeter;
        } else if (feature.geometry.type === 'LineString') {
          const distance = window.turf.length(feature, { units: 'meters' }) * 1000;
          totalDistance += distance;
        }
      });

      setMeasurements({
        area: formatArea(totalArea, currentUnit),
        perimeter: formatDistance(totalPerimeter, currentUnit),
        distance: formatDistance(totalDistance, currentUnit),
        featureCount: selectedFeatures.features.length
      });
      setShowMeasurements(true);
    } else {
      setShowMeasurements(false);
    }
  };

  const formatArea = (areaInSqMeters, unit) => {
    if (areaInSqMeters === 0) return '-';

    let value, unitLabel;

    switch (unit) {
      case 'kilometers':
        value = areaInSqMeters / 1000000;
        unitLabel = 'km²';
        break;
      case 'feet':
        value = areaInSqMeters / 0.092903;
        unitLabel = 'ft²';
        break;
      case 'miles':
        value = areaInSqMeters / 2590000;
        unitLabel = 'mi²';
        break;
      case 'acres':
        value = areaInSqMeters / 4046.86;
        unitLabel = 'acres';
        break;
      case 'hectares':
        value = areaInSqMeters / 10000;
        unitLabel = 'ha';
        break;
      default:
        value = areaInSqMeters;
        unitLabel = 'm²';
    }

    return `${value.toFixed(2)} ${unitLabel}`;
  };

  const formatDistance = (distanceInMeters, unit) => {
    if (distanceInMeters === 0) return '-';

    let value, unitLabel;

    switch (unit) {
      case 'kilometers':
        value = distanceInMeters / 1000;
        unitLabel = 'km';
        break;
      case 'feet':
        value = distanceInMeters / 0.3048;
        unitLabel = 'ft';
        break;
      case 'miles':
        value = distanceInMeters / 1609.34;
        unitLabel = 'mi';
        break;
      default:
        value = distanceInMeters;
        unitLabel = 'm';
    }

    return `${value.toFixed(2)} ${unitLabel}`;
  };

  const setDrawMode = (mode) => {
    if (drawRef.current) {
      drawRef.current.changeMode(mode);
      setCurrentTool(mode);
    }
  };

  const clearAll = () => {
    if (drawRef.current) {
      drawRef.current.deleteAll();
      updateMeasurements(drawRef.current);
    }
  };

  const handleLayerChange = (layerType) => {
    if (!mapInstanceRef.current) return;

    const map = mapInstanceRef.current;

    // Hide all layers first
    if (map.getLayer('osm-layer')) {
      map.setLayoutProperty('osm-layer', 'visibility', 'none');
    }
    if (map.getLayer('droneRasterLayer')) {
      map.setLayoutProperty('droneRasterLayer', 'visibility', 'none');
    }

    // Show selected layer
    switch (layerType) {
      case 'satellite':
      case 'street':
        if (map.getLayer('osm-layer')) {
          map.setLayoutProperty('osm-layer', 'visibility', 'visible');
        }
        break;
      case 'hybrid':
        if (map.getLayer('droneRasterLayer')) {
          map.setLayoutProperty('droneRasterLayer', 'visibility', 'visible');
        }
        if (map.getLayer('osm-layer')) {
          map.setLayoutProperty('osm-layer', 'visibility', 'visible');
        }
        break;
      case 'drone':
        if (map.getLayer('droneRasterLayer')) {
          map.setLayoutProperty('droneRasterLayer', 'visibility', 'visible');
        }
        break;
    }

    setActiveLayer(layerType);
  };

  const toggleSection = (sectionId) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  const exportToGeoJSON = () => {
    if (!drawRef.current) return;
    
    const features = drawRef.current.getAll();
    if (features.features.length === 0) {
      alert('No features to export! Draw something first.');
      return;
    }

    const data = JSON.stringify(features, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = 'drone_mapping_features.geojson';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportMeasurements = () => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const content = `Drone Mapping Measurements
Generated: ${new Date().toLocaleString()}
------------------------------------------
Area: ${measurements.area}
Perimeter: ${measurements.perimeter}
Distance: ${measurements.distance}
Number of Features: ${measurements.featureCount}
------------------------------------------`;

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `drone_mapping_measurements_${timestamp}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const applyBuffer = () => {
    alert(`Buffer analysis would be applied here with distance: ${bufferSettings.distance} ${bufferSettings.unit}`);
    setShowBufferPanel(false);
  };

  const handleUnitChange = (newUnit) => {
    setCurrentUnit(newUnit);
    if (drawRef.current) {
      updateMeasurements(drawRef.current);
    }
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  return (
    <div className={styles.container}>
      {/* App Header */}
      <div className={styles.appHeader}>
        <div className={styles.appTitle}>
          <i className="fas fa-drone"></i>
          <h1>Advanced Drone Mapping Interface</h1>
        </div>
        <div className={styles.headerControls}>
          <select
            className={styles.unitSelector}
            value={currentUnit}
            onChange={(e) => handleUnitChange(e.target.value)}
          >
            <option value="meters">Meters</option>
            <option value="kilometers">Kilometers</option>
            <option value="feet">Feet</option>
            <option value="miles">Miles</option>
            <option value="acres">Acres</option>
            <option value="hectares">Hectares</option>
          </select>
        </div>
      </div>

      {/* Main Container */}
      <div className={styles.mainContainer}>
        {/* Sidebar */}
        <div className={styles.sidebar}>
          {/* Drawing Tools */}
          <div className={styles.toolSection}>
            <div
              className={styles.toolHeader}
              onClick={() => toggleSection('drawing')}
            >
              <i className={`fas fa-draw-polygon ${styles.toolHeaderIcon}`}></i>
              Drawing Tools
              <i className={`fas fa-chevron-down ${styles.chevronIcon} ${expandedSections.drawing ? styles.chevronIconExpanded : ''}`}></i>
            </div>
            <div className={`${styles.toolContent} ${expandedSections.drawing ? styles.toolContentExpanded : styles.toolContentCollapsed}`}>
              <div className={styles.toolGrid}>
                <button
                  className={`${styles.toolBtn} ${currentTool === 'draw_point' ? styles.toolBtnActive : ''}`}
                  onClick={() => setDrawMode('draw_point')}
                >
                  <i className="fas fa-map-pin"></i> Point
                </button>
                <button
                  className={`${styles.toolBtn} ${currentTool === 'draw_line_string' ? styles.toolBtnActive : ''}`}
                  onClick={() => setDrawMode('draw_line_string')}
                >
                  <i className="fas fa-minus"></i> Line
                </button>
                <button
                  className={`${styles.toolBtn} ${currentTool === 'draw_polygon' ? styles.toolBtnActive : ''}`}
                  onClick={() => setDrawMode('draw_polygon')}
                >
                  <i className="fas fa-draw-polygon"></i> Polygon
                </button>
                <button
  className={`${styles.toolBtn} ${currentTool === 'simple_select' ? styles.toolBtnActive : ''}`}
  onClick={() => setDrawMode('simple_select')}
>
  <i className="fas fa-mouse-pointer"></i> Select
</button>
</div>
<div className={styles.toolGrid}>
  <button className={styles.toolBtn} onClick={clearAll}>
    <i className="fas fa-trash"></i> Clear All
  </button>
  <button className={styles.toolBtn} onClick={() => {}}>
    <i className="fas fa-undo"></i> Undo
  </button>
</div>
</div>
</div>

{/* Measurement Tools */}
<div className={styles.toolSection}>
  <div
    className={styles.toolHeader}
    onClick={() => toggleSection('measurement')}
  >
    <i className={`fas fa-ruler ${styles.toolHeaderIcon}`}></i>
    Measurements
    <i className={`fas fa-chevron-down ${styles.chevronIcon} ${expandedSections.measurement ? styles.chevronIconExpanded : ''}`}></i>
  </div>
  <div className={`${styles.toolContent} ${expandedSections.measurement ? styles.toolContentExpanded : styles.toolContentCollapsed}`}>
    <div className={`${styles.measurements} ${showMeasurements ? styles.measurementsShow : ''}`}>
      <div className={styles.measurementItem}>
        <span className={styles.measurementLabel}>Area:</span>
        <span className={styles.measurementValue}>{measurements.area}</span>
      </div>
      <div className={styles.measurementItem}>
        <span className={styles.measurementLabel}>Perimeter:</span>
        <span className={styles.measurementValue}>{measurements.perimeter}</span>
      </div>
      <div className={styles.measurementItem}>
        <span className={styles.measurementLabel}>Distance:</span>
        <span className={styles.measurementValue}>{measurements.distance}</span>
      </div>
      <div className={styles.measurementItem}>
        <span className={styles.measurementLabel}>Features:</span>
        <span className={styles.measurementValue}>{measurements.featureCount}</span>
      </div>
    </div>
    <div className={styles.toolGrid}>
      <button className={styles.toolBtn} onClick={exportToGeoJSON}>
        <i className="fas fa-file-export"></i> Download GeoJSON
      </button>
      <button className={styles.toolBtn} onClick={exportMeasurements}>
        <i className="fas fa-file-alt"></i> Download Measurements
      </button>
    </div>
    <div className={styles.exportLoading} style={{ display: exportLoading ? 'block' : 'none' }}>
      <i className="fas fa-spinner fa-spin"></i> Preparing Shapefile...
    </div>
  </div>
</div>

{/* Coordinates */}
<div className={styles.toolSection}>
  <div
    className={styles.toolHeader}
    onClick={() => toggleSection('coordinates')}
  >
    <i className={`fas fa-crosshairs ${styles.toolHeaderIcon}`}></i>
    Coordinates
    <i className={`fas fa-chevron-down ${styles.chevronIcon} ${expandedSections.coordinates ? styles.chevronIconExpanded : ''}`}></i>
  </div>
  <div className={`${styles.toolContent} ${expandedSections.coordinates ? styles.toolContentExpanded : styles.toolContentCollapsed}`}>
    <div className={styles.coordinatesDisplay}>
      <div className={styles.label}>Current Position:</div>
      <div>{coordinates.current}</div>
    </div>
    <div className={styles.coordinatesDisplay}>
      <div className={styles.label}>Map Center:</div>
      <div>{coordinates.center}</div>
    </div>
  </div>
</div>

{/* Layer Controls */}
<div className={styles.toolSection}>
  <div
    className={styles.toolHeader}
    onClick={() => toggleSection('layers')}
  >
    <i className={`fas fa-layer-group ${styles.toolHeaderIcon}`}></i>
    Map Layers
    <i className={`fas fa-chevron-down ${styles.chevronIcon} ${expandedSections.layers ? styles.chevronIconExpanded : ''}`}></i>
  </div>
  <div className={`${styles.toolContent} ${expandedSections.layers ? styles.toolContentExpanded : styles.toolContentCollapsed}`}>
    <div className={styles.toolGrid}>
      <button
        className={`${styles.toolBtn} ${activeLayer === 'street' ? styles.toolBtnActive : ''}`}
        onClick={() => handleLayerChange('street')}
      >
        <i className="fas fa-map"></i> Street
      </button>
      <button
        className={`${styles.toolBtn} ${activeLayer === 'satellite' ? styles.toolBtnActive : ''}`}
        onClick={() => handleLayerChange('satellite')}
      >
        <i className="fas fa-globe"></i> Satellite
      </button>
      <button
        className={`${styles.toolBtn} ${activeLayer === 'hybrid' ? styles.toolBtnActive : ''}`}
        onClick={() => handleLayerChange('hybrid')}
      >
        <i className="fas fa-layer-group"></i> Hybrid
      </button>
      <button
        className={`${styles.toolBtn} ${activeLayer === 'drone' ? styles.toolBtnActive : ''}`}
        onClick={() => handleLayerChange('drone')}
      >
        <i className="fas fa-drone"></i> Drone
      </button>
    </div>
  </div>
</div>
</div>

{/* Map Container */}
<div className={styles.mapContainer}>
  <div ref={mapRef} className={styles.map}></div>
  
  {/* Floating Analysis Panel */}
  {showBufferPanel && (
    <div className={styles.floatingPanel}>
      <div className={styles.panelTitle}>
        <i className="fas fa-circle"></i>
        Buffer Analysis
      </div>
      <div className={styles.inputGroup}>
        <label>Buffer Distance:</label>
        <input
          type="number"
          value={bufferSettings.distance}
          onChange={(e) => setBufferSettings({...bufferSettings, distance: parseInt(e.target.value)})}
          min="0"
        />
      </div>
      <div className={styles.inputGroup}>
        <label>Unit:</label>
        <select
          value={bufferSettings.unit}
          onChange={(e) => setBufferSettings({...bufferSettings, unit: e.target.value})}
        >
          <option value="meters">Meters</option>
          <option value="kilometers">Kilometers</option>
          <option value="feet">Feet</option>
        </select>
      </div>
      <div className={styles.btnGroup}>
        <button className={styles.btnPrimary} onClick={applyBuffer}>
          Apply
        </button>
        <button className={styles.btnSecondary} onClick={() => setShowBufferPanel(false)}>
          Cancel
        </button>
      </div>
    </div>
  )}
  
  {/* Custom Zoom Controls */}
  <div className={styles.zoomControls}>
    <div className={styles.zoomControl} onClick={handleZoomIn}>
      +
    </div>
    <div className={styles.zoomControl} onClick={handleZoomOut}>
      -
    </div>
  </div>
  
  {/* Status Bar */}
  <div className={styles.statusBar}>
    <div className={styles.statusItem}>
      <i className="fas fa-map-marker-alt"></i>
      <span>{statusInfo.coords}</span>
    </div>
    <div className={styles.statusItem}>
      <i className="fas fa-search"></i>
      <span>{statusInfo.zoom}</span>
    </div>
    <div className={styles.statusItem}>
      <i className="fas fa-ruler-combined"></i>
      <span>{statusInfo.scale}</span>
    </div>
  </div>
</div>
</div>
</div>
);
};

export default DroneMapping;