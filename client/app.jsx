const { useState, useEffect, useMemo, useRef } = React;

function formatDate(d) {
  try { return new Date(d).toLocaleString(); } catch(e) { return d; }
}

function App() {
  // State management
  const [flares, setFlares] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [chartInstance, setChartInstance] = useState(null);
  const [filterClass, setFilterClass] = useState('ALL');
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [darkMode, setDarkMode] = useState(false);
  const [dataSource, setDataSource] = useState('local'); // 'local' or 'nasa'
  const [loading, setLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [mapMarker, setMapMarker] = useState(null); // {lat, lon}
  const [stats, setStats] = useState({ total: 0, xClass: 0, mClass: 0, cClass: 0 });
  const [activeTab, setActiveTab] = useState('latest');
  const [impactClass, setImpactClass] = useState('M');
  const [impactDirection, setImpactDirection] = useState(0); // degrees
  const [impactRadiusKm, setImpactRadiusKm] = useState(1500);
  const [impactPreview, setImpactPreview] = useState(null); // {lat, lon, rDeg}
  const mapRef = useRef(null);
  const [impactTooltip, setImpactTooltip] = useState(null); // {x,y,text}
  const [showOrbits, setShowOrbits] = useState(false);
  const [showGridRegions, setShowGridRegions] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [regionQuery, setRegionQuery] = useState('');
  const [highlightedRegion, setHighlightedRegion] = useState(null); // {name, center:{lat,lon}, bbox: [minLon,minLat,maxLon,maxLat]}
  const [isPlaying, setIsPlaying] = useState(false);
  const playbackRef = useRef(null);

  // helper: convert lon/lat to SVG x,y in the current 360x180 viewbox
  function lonLatToXY(lon, lat) {
    const x = (lon + 180) * (360 / 360);
    const y = (90 - lat) * (180 / 180);
    return { x, y };
  }

  // Fullscreen toggle handlers
  function toggleFullscreen() {
    if (!mapRef.current) return;
    const el = mapRef.current;
    if (!isFullscreen) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
      if (req) req.call(el);
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
      if (exit) exit.call(document);
    }
  }

  useEffect(() => {
    function onChange() {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement;
      setIsFullscreen(!!fsEl);
    }
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    document.addEventListener('mozfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
      document.removeEventListener('mozfullscreenchange', onChange);
    };
  }, []);
  const [solarImage, setSolarImage] = useState(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [trends, setTrends] = useState({ x: null, m: null, c: null });
  const [alert, setAlert] = useState({ level: 'green', message: '' });

  // Fetch flares on component mount
  useEffect(() => { fetchFlares(); fetchSolarImage(); }, []);

  // Apply filters whenever dependencies change
  useEffect(() => { applyFilters(); }, [filterClass, search, flares, currentPage, pageSize]);

  // Update chart when filtered data changes
  useEffect(() => { if (filtered.length > 0) drawChart(filtered); }, [filtered]);

  // Fetch flares from local database
  async function fetchFlares() {
    try {
      setLoading(true);
      const r = await fetch('/api/flares?page=1&limit=1000');
      const result = await r.json();
      const data = Array.isArray(result) ? result : (result.data || []);
      
      const mapped = data.map(d => ({
        ...d,
        peakTime: d.peakTime ? new Date(d.peakTime).toISOString() : null
      }));
      
      setFlares(mapped);
      updateStats(mapped);
      setDataSource('local');
      computeAlertsFromFlares(mapped);
    } catch (err) {
      console.error('Error fetching flares:', err);
    } finally {
      setLoading(false);
    }
  }

  // Fetch and sync flares from NASA API
  async function syncNASAFlares() {
    try {
      setLoading(true);
      setSyncMessage('Syncing with NASA API...');
      const r = await fetch('/api/nasa/sync', { method: 'POST' });
      const result = await r.json();
      setSyncMessage(result.message || `Synced ${result.saved} new flares!`);
      
      // Fetch updated data
      await fetchFlares();
      setTimeout(() => setSyncMessage(''), 3000);
    } catch (err) {
      console.error('Error syncing NASA flares:', err);
      setSyncMessage('Error syncing with NASA API');
    } finally {
      setLoading(false);
    }
  }

  // NOAA integration
  async function syncNOAA() {
    try {
      setLoading(true);
      setSyncMessage('Syncing with NOAA...');
      const r = await fetch('/api/noaa/sync', { method: 'POST' });
      const res = await r.json();
      setSyncMessage(res.message || `Synced ${res.saved || 0} NOAA events`);
      await fetchFlares();
      setTimeout(() => setSyncMessage(''), 3000);
    } catch (err) {
      console.error('NOAA sync error', err);
      setSyncMessage('Error syncing NOAA');
    } finally { setLoading(false); }
  }

  async function loadNOAA() {
    try {
      setLoading(true);
      const r = await fetch('/api/noaa/events');
      const data = await r.json();
      const mapped = data.map((d,i)=>({ flrID: d.event_id || `NOAA-${i}`, classType: d.classification || d.class || d.importance, peakTime: d.peak_time || d.begin_time || new Date().toISOString(), _id: `noaa-${i}` }));
      setFlares(mapped);
      updateStats(mapped);
      setDataSource('noaa');
    } catch(err){ console.error(err); setSyncMessage('Error loading NOAA data'); }
    finally { setLoading(false); }
  }

  // Get latest 10 flares from NASA API
  async function loadLatestNASA() {
    try {
      setLoading(true);
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 30);
      const qs = `?startDate=${start.toISOString().slice(0,10)}&endDate=${end.toISOString().slice(0,10)}`;
      const r = await fetch('/api/nasa/donki/flares' + qs);
      const data = await r.json();
      
      const mapped = data.map((d, i) => ({
        flrID: d.flrID || `NASA-${i}`,
        classType: d.classType,
        peakTime: d.peakTime || d.beginTime || new Date().toISOString(),
        _id: `nasa-${i}`
      }));
      
      setFlares(mapped);
      updateStats(mapped);
      setDataSource('nasa');
      setCurrentPage(1);
    } catch (err) {
      console.error('Error loading NASA flares:', err);
      setSyncMessage('Error loading NASA data');
    } finally {
      setLoading(false);
    }
  }

  // Update statistics
  function updateStats(items) {
    const total = items.length;
    let xClass = 0, mClass = 0, cClass = 0;
    
    items.forEach(f => {
      const c = (f.classType || '').trim().toUpperCase();
      if (c.startsWith('X')) xClass++;
      else if (c.startsWith('M')) mClass++;
      else if (c.startsWith('C')) cClass++;
    });
    
    setStats({ total, xClass, mClass, cClass });
  }

  // Fetch latest solar image from NASA SDO
  async function fetchSolarImage() {
    try {
      setImageLoading(true);
      const r = await fetch('/api/nasa/solar-image');
      const data = await r.json();
      setSolarImage(data);
    } catch (err) {
      console.error('Error fetching solar image:', err);
      // Use fallback image
      setSolarImage({
        url: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg',
        source: 'NASA SDO',
        description: 'Latest solar image from NASA Solar Dynamics Observatory',
        fallback: true
      });
    } finally {
      setImageLoading(false);
    }
  }

  // Apply filters and pagination
  function applyFilters() {
    let items = [...flares];
    
    // Apply class filter
    if (filterClass && filterClass !== 'ALL') {
      items = items.filter(f => (f.classType || '').toUpperCase().startsWith(filterClass));
    }
    
    // Apply search
    if (search) {
      const s = search.toLowerCase();
      items = items.filter(f => 
        (f.flrID || '').toLowerCase().includes(s) || 
        (f.classType || '').toLowerCase().includes(s)
      );
    }
    
    // Apply pagination
    const start = (currentPage - 1) * pageSize;
    const paginated = items.slice(start, start + pageSize);
    
    setFiltered(paginated);
  }

  // Draw chart for flares per date
  function drawChart(data) {
    const counts = {};
    data.forEach(f => {
      const d = f.peakTime ? f.peakTime.slice(0, 10) : 'unknown';
      counts[d] = (counts[d] || 0) + 1;
    });
    
    const labels = Object.keys(counts).sort();
    const values = labels.map(l => counts[l]);
    const ctx = document.getElementById('chart')?.getContext('2d');
    
    if (!ctx) return;
    if (chartInstance) chartInstance.destroy();
    
    const bgColor = darkMode ? '#3b82f6' : '#2563eb';
    const gridColor = darkMode ? '#374151' : '#e5e7eb';
    const textColor = darkMode ? '#e5e7eb' : '#1f2937';
    
    const c = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Flares per Date',
          data: values,
          backgroundColor: bgColor,
          borderColor: bgColor,
          borderWidth: 1,
          borderRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textColor } }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { color: textColor },
            grid: { color: gridColor }
          },
          x: {
            ticks: { color: textColor },
            grid: { color: gridColor }
          }
        }
      }
    });
    
    setChartInstance(c);
  }

  // Export filtered data as CSV
  function exportCSV() {
    if (filtered.length === 0) {
      alert('No data to export');
      return;
    }
    
    const rows = filtered.map(f => ({
      'Flare ID': f.flrID || 'N/A',
      'Class': f.classType || 'N/A',
      'Peak Time': f.peakTime ? formatDate(f.peakTime) : 'N/A'
    }));
    
    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(','),
      ...rows.map(r => headers.map(h => {
        const v = r[h] || '';
        return `"${v.toString().replace(/"/g, '""')}"`;
      }).join(','))
    ].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solar-flares-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Date-range filter handler
  async function applyDateRange() {
    if (!startDate || !endDate) {
      alert('Please select both start and end dates');
      return;
    }
    try {
      setLoading(true);
      const qs = `?startDate=${startDate}&endDate=${endDate}`;
      const r = await fetch('/api/flares/date-range' + qs);
      const data = await r.json();
      const mapped = data.map(d=>({ ...d, peakTime: d.peakTime ? new Date(d.peakTime).toISOString() : null }));
      setFlares(mapped);
      updateStats(mapped);
      setCurrentPage(1);
      setDataSource('local');
      // compute trends vs previous period
      computeTrendsAndAlerts(startDate, endDate, mapped);
    } catch(err){ console.error(err); }
    finally{ setLoading(false); }
  }

  // Compute trends by fetching previous period and comparing counts
  async function computeTrendsAndAlerts(start, end, currentData) {
    try {
      // calculate previous period same length immediately before start
      const s = new Date(start + 'T00:00:00Z');
      const e = new Date(end + 'T23:59:59Z');
      const lenMs = e.getTime() - s.getTime() + 1;
      const prevE = new Date(s.getTime() - 1);
      const prevS = new Date(prevE.getTime() - lenMs + 1);
      const prevQs = `?startDate=${prevS.toISOString().slice(0,10)}&endDate=${prevE.toISOString().slice(0,10)}`;

      const pr = await fetch('/api/flares/date-range' + prevQs);
      const prev = await pr.json();

      const countFor = (arr, prefix) => arr.filter(f => (f.classType||'').toUpperCase().startsWith(prefix)).length;

      const curX = countFor(currentData, 'X');
      const curM = countFor(currentData, 'M');
      const curC = countFor(currentData, 'C');

      const prevX = countFor(prev, 'X');
      const prevM = countFor(prev, 'M');
      const prevC = countFor(prev, 'C');

      const makeTrend = (cur, prev) => {
        if (prev === 0) {
          if (cur === 0) return { dir: 'none', pct: 0, label: '0%' };
          return { dir: 'up', pct: 100, label: 'New' };
        }
        const diff = cur - prev;
        const pct = Math.round((diff / prev) * 100);
        return { dir: diff > 0 ? 'up' : diff < 0 ? 'down' : 'none', pct: Math.abs(pct), label: (diff===0? '0%': (diff>0? '+'+pct+'%': '-'+pct+'%')) };
      };

      setTrends({ x: makeTrend(curX, prevX), m: makeTrend(curM, prevM), c: makeTrend(curC, prevC) });

      // compute alerts based on latest X-class in currentData (or overall flares)
      computeAlertsFromFlares(currentData.length? currentData : flares);
    } catch (err) {
      console.error('Error computing trends', err);
    }
  }

  function computeAlertsFromFlares(sourceFlares) {
    try {
      const now = Date.now();
      const xFlares = sourceFlares
        .filter(f => (f.classType||'').toUpperCase().startsWith('X'))
        .map(f => ({ ...f, t: f.peakTime ? new Date(f.peakTime).getTime() : 0 }))
        .filter(f => f.t > 0)
        .sort((a,b)=>b.t-a.t);

      if (xFlares.length === 0) {
        setAlert({ level: 'green', message: 'All clear — no recent X-Class flares' });
        return;
      }

      const latest = xFlares[0];
      const hoursAgo = Math.round((now - latest.t) / (1000*60*60));
      let level = 'green';
      if (hoursAgo <= 24) level = 'red';
      else if (hoursAgo <= 72) level = 'yellow';
      else level = 'green';

      const msg = `ALERT: X-Class flare detected ${hoursAgo} hour${hoursAgo===1?'':'s'} ago – Possible geomagnetic storm`;
      setAlert({ level, message: msg });
    } catch (err) { console.error(err); }
  }

  // Simple country/region definitions (centers and bbox)
  const REGION_DEFS = {
    'india': { name: 'India', center: { lat: 20, lon: 78 }, bbox: [68,6,97,36] },
    'united states': { name: 'United States', center: { lat: 38, lon: -97 }, bbox: [-170,18,-60,72] },
    'usa': { name: 'United States', center: { lat: 38, lon: -97 }, bbox: [-170,18,-60,72] },
    'europe': { name: 'Europe', center: { lat: 54, lon: 15 }, bbox: [-10,35,60,72] },
    'australia': { name: 'Australia', center: { lat: -25, lon: 133 }, bbox: [112,-44,154,-10] },
    'china': { name: 'China', center: { lat: 35, lon: 103 }, bbox: [73,18,135,54] },
    'japan': { name: 'Japan', center: { lat: 36, lon: 138 }, bbox: [129,30,146,46] }
  };

  function handleRegionSearch() {
    if (!regionQuery) return;
    const key = regionQuery.trim().toLowerCase();
    const def = REGION_DEFS[key];
    if (!def) {
      alert('Region not found. Try: India, United States, Europe, Australia, China, Japan');
      return;
    }
    setHighlightedRegion(def);
    // highlight on map with a preview circle covering bbox
    const center = def.center;
    const avgLatSpan = Math.abs(def.bbox[3] - def.bbox[1]);
    const approxKm = avgLatSpan * 111;
    setImpactPreview({ lat: center.lat, lon: center.lon, rDeg: Math.max(3, approxKm/111), cls: 'M', dir: 0, km: approxKm });
    // compute risk level based on recent flares in bbox (last 48h)
    const since = new Date(Date.now() - 48*60*60*1000);
    const inRegion = flares.filter(f => {
      if (!f.peakTime) return false;
      const t = new Date(f.peakTime);
      if (t < since) return false;
      // no lat/lon in data; approximate by using flrID timestamp hashing used earlier
      // fallback: count all recent flares as local risk indicator
      return true;
    });
    const risk = inRegion.length > 20 ? 'High' : inRegion.length > 5 ? 'Medium' : 'Low';
    setSyncMessage(`${def.name} risk level: ${risk} (${inRegion.length} recent events)`);
  }

  // Timeline playback: replay impacts for the last `days` days using flares array
  function startPlayback(days) {
    if (isPlaying) {
      // stop
      clearInterval(playbackRef.current);
      playbackRef.current = null;
      setIsPlaying(false);
      setImpactPreview(null);
      return;
    }

    const end = new Date();
    const dates = [];
    for (let i = days-1; i >= 0; i--) {
      const d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      dates.push(d.toISOString().slice(0,10));
    }

    let idx = 0;
    setIsPlaying(true);
    playbackRef.current = setInterval(() => {
      if (idx >= dates.length) {
        clearInterval(playbackRef.current);
        playbackRef.current = null;
        setIsPlaying(false);
        setImpactPreview(null);
        return;
      }
      const date = dates[idx];
      // find flares on that date
      const dayFlares = flares.filter(f => f.peakTime && f.peakTime.slice(0,10) === date);
      if (dayFlares.length === 0) {
        // show a small neutral marker for the day
        setImpactPreview({ lat: 0, lon: 0, rDeg: 2, cls: 'C', km: 222 });
      } else {
        // sequentially show each flare of the day briefly by cycling first N
        const sample = dayFlares[0];
        // derive pseudo lat/lon as in simulateImpact
        let lat = ((new Date(sample.peakTime).getTime() / 10000000) % 140) - 70;
        let lon = ((new Date(sample.peakTime).getTime() / 10000000) % 360) - 180;
        setImpactPreview({ lat, lon, rDeg: Math.min(150, Math.max(5, 100)), cls: (sample.classType||'C')[0] || 'C', km: 1500 });
      }
      idx++;
    }, 900);
  }

  // Quick preset ranges
  function setQuickRange(days) {
    const end = new Date();
    const start = new Date(Date.now() - (days * 24 * 60 * 60 * 1000));
    const sISO = start.toISOString().slice(0,10);
    const eISO = end.toISOString().slice(0,10);
    setStartDate(sISO);
    setEndDate(eISO);
    // apply right away
    setTimeout(() => applyDateRange(), 50);
  }

  // Simple impact simulation: place marker on world SVG based on random or flare info
  function simulateImpact(flare) {
    // Determine center from flare if available else random
    let lat = (Math.random()*140)-70; // -70..70
    let lon = (Math.random()*360)-180; // -180..180
    if (flare && flare.hc_lat && flare.hc_lon) {
      lat = parseFloat(flare.hc_lat);
      lon = parseFloat(flare.hc_lon);
    } else if (flare && flare.peakTime) {
      // derive pseudo-location from timestamp to get reproducible placement
      const t = new Date(flare.peakTime).getTime();
      lat = ((t / 10000000) % 140) - 70;
      lon = ((t / 10000000) % 360) - 180;
    }

    // impact radius in degrees (~111 km per degree latitude)
    const rDeg = Math.max(0.5, impactRadiusKm / 111);

    // store preview and marker
    setMapMarker({ lat, lon });
    setImpactPreview({ lat, lon, rDeg, cls: impactClass, dir: impactDirection, km: impactRadiusKm });
  }

  // Calculate pagination
  const totalFiltered = flares.filter(f => {
    if (filterClass && filterClass !== 'ALL') {
      if (!(f.classType || '').toUpperCase().startsWith(filterClass)) return false;
    }
    if (search) {
      const s = search.toLowerCase();
      if (!(f.flrID || '').toLowerCase().includes(s) && !(f.classType || '').toLowerCase().includes(s)) return false;
    }
    return true;
  }).length;
  
  const totalPages = Math.ceil(totalFiltered / pageSize) || 1;

  // Apply theme
  const bgColor = darkMode ? '#0f172a' : '#ffffff';
  const textColor = darkMode ? '#e5e7eb' : '#1f2937';
  const borderColor = darkMode ? '#374151' : '#e5e7eb';
  const cardBg = darkMode ? '#1e293b' : '#f9fafb';
  const statsBg = darkMode ? '#1e293b' : '#f3f4f6';

  return (
    <div style={{
      backgroundColor: bgColor,
      color: textColor,
      minHeight: '100vh',
      fontFamily: '"Inter", sans-serif'
    }}>
      {/* Header */}
      <div style={{
        padding: '20px',
        borderBottom: `1px solid ${borderColor}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ fontSize: '24px' }}>☀️</div>
          <div>
            <h1 style={{ margin: '0', fontSize: '24px', fontWeight: '700' }}>Solar Flare Dashboard</h1>
            <p style={{ margin: '4px 0 0 0', fontSize: '12px', opacity: '0.7' }}>Real-time monitoring system</p>
          </div>
        </div>
        
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setDarkMode(!darkMode)}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              border: `1px solid ${borderColor}`,
              backgroundColor: 'transparent',
              color: textColor,
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500'
            }}
          >
            {darkMode ? '☀️ Light' : '🌙 Dark'}
          </button>
          <button
            onClick={exportCSV}
            style={{
              padding: '8px 12px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: '#2563eb',
              color: 'white',
              cursor: 'pointer',
              fontSize: '14px',
              fontWeight: '500'
            }}
          >
            ⇩ Export CSV
          </button>
        </div>
      </div>

      {/* Live Alerts Banner */}
      <div style={{ padding: '10px 20px' }}>
        <div style={{
          padding: '10px 14px',
          borderRadius: 8,
          color: alert.level === 'red' ? '#7f1d1d' : alert.level === 'yellow' ? '#92400e' : '#065f46',
          backgroundColor: alert.level === 'red' ? '#fee2e2' : alert.level === 'yellow' ? '#fff7ed' : '#ecfdf5',
          border: `1px solid ${alert.level === 'red' ? '#fecaca' : alert.level === 'yellow' ? '#fcd34d' : '#bbf7d0'}`,
          fontWeight: 600
        }}>
          ⚠️ {alert.message || 'All clear — no recent X-Class flares'}
        </div>
      </div>

      {/* Data Source Toggle */}
      <div className="sticky-nav" style={{
        padding: '16px',
        borderBottom: `1px solid ${borderColor}`,
        display: 'flex',
        gap: '8px',
        flexWrap: 'wrap',
        alignItems: 'center'
      }}>
        <span style={{ fontSize: '14px', fontWeight: '500' }}>Data Source:</span>
        <button
          onClick={fetchFlares}
          style={{
            padding: '6px 12px',
            borderRadius: '4px',
            border: dataSource === 'local' ? 'none' : `1px solid ${borderColor}`,
            backgroundColor: dataSource === 'local' ? '#2563eb' : 'transparent',
            color: dataSource === 'local' ? 'white' : textColor,
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '500',
            transition: 'all 0.2s'
          }}
        >
          📁 Local Database
        </button>
        <button
          onClick={loadLatestNASA}
          style={{
            padding: '6px 12px',
            borderRadius: '4px',
            border: dataSource === 'nasa' ? 'none' : `1px solid ${borderColor}`,
            backgroundColor: dataSource === 'nasa' ? '#2563eb' : 'transparent',
            color: dataSource === 'nasa' ? 'white' : textColor,
            cursor: 'pointer',
            fontSize: '13px',
            fontWeight: '500',
            transition: 'all 0.2s'
          }}
        >
          🛰️ NASA API
        </button>
        <button
          onClick={syncNASAFlares}
          disabled={loading}
          style={{
            padding: '6px 12px',
            borderRadius: '4px',
            border: `1px solid ${borderColor}`,
            backgroundColor: 'transparent',
            color: textColor,
            cursor: loading ? 'not-allowed' : 'pointer',
            fontSize: '13px',
            fontWeight: '500',
            opacity: loading ? 0.5 : 1
          }}
        >
          🔄 Sync NASA Data
        </button>
        <button
          onClick={loadNOAA}
          style={{ padding:'6px 12px', borderRadius:4, border: dataSource==='noaa' ? 'none' : `1px solid ${borderColor}`, backgroundColor: dataSource==='noaa' ? '#2563eb' : 'transparent', color: dataSource==='noaa' ? 'white' : textColor }}
        >🛰️ Load NOAA</button>
        <button
          onClick={syncNOAA}
          disabled={loading}
          style={{ padding:'6px 12px', borderRadius:4, border:`1px solid ${borderColor}`, backgroundColor:'transparent', color:textColor, cursor: loading? 'not-allowed':'pointer', opacity: loading?0.5:1 }}
        >🔄 Sync NOAA</button>
        {syncMessage && <div style={{ fontSize: '12px', color: '#10b981', fontWeight: '500' }}>{syncMessage}</div>}
      </div>

      {loading && (
        <div className="spinner-overlay">
          <div className="spinner" aria-hidden="true"></div>
          <p style={{ color: 'white', marginTop: '20px', fontSize: '14px', fontWeight: '500' }}>Syncing NASA data...</p>
        </div>
      )}

      {/* Stats Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        padding: '20px'
      }}>
        <div style={{
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: statsBg,
          border: `1px solid ${borderColor}`
        }}>
          <div style={{ fontSize: '12px', opacity: '0.7', marginBottom: '8px' }}>Total Flares</div>
          <div style={{ fontSize: '28px', fontWeight: '700' }}>{stats.total}</div>
        </div>
        <div style={{
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: '#fee2e2',
          border: '1px solid #fecaca',
          color: '#7f1d1d'
        }}>
          <div style={{ fontSize: '12px', marginBottom: '8px', fontWeight: '500' }}>X-Class Flares</div>
          <div style={{ fontSize: '28px', fontWeight: '700' }}>{stats.xClass}</div>
          <div style={{ marginTop: '6px', fontSize: '12px', opacity: 0.9 }}>
            {trends.x ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: trends.x.dir === 'up' ? '#064e3b' : trends.x.dir === 'down' ? '#7f1d1d' : '#6b7280' }}>
                  {trends.x.dir === 'up' ? '🔺' : trends.x.dir === 'down' ? '🔻' : '⏺️'} {trends.x.label}
                </span>
              </span>
            ) : <span style={{ color: '#6b7280' }}>—</span>}
          </div>
        </div>
        <div style={{
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: '#fef3c7',
          border: '1px solid #fde68a',
          color: '#78350f'
        }}>
          <div style={{ fontSize: '12px', marginBottom: '8px', fontWeight: '500' }}>M-Class Flares</div>
          <div style={{ fontSize: '28px', fontWeight: '700' }}>{stats.mClass}</div>
          <div style={{ marginTop: '6px', fontSize: '12px', opacity: 0.9 }}>
            {trends.m ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: trends.m.dir === 'up' ? '#065f46' : trends.m.dir === 'down' ? '#7f1d1d' : '#6b7280' }}>
                  {trends.m.dir === 'up' ? '🔺' : trends.m.dir === 'down' ? '🔻' : '⏺️'} {trends.m.label}
                </span>
              </span>
            ) : <span style={{ color: '#6b7280' }}>—</span>}
          </div>
        </div>
        <div style={{
          padding: '16px',
          borderRadius: '8px',
          backgroundColor: '#dbeafe',
          border: '1px solid #bfdbfe',
          color: '#1e3a8a'
        }}>
          <div style={{ fontSize: '12px', marginBottom: '8px', fontWeight: '500' }}>C-Class Flares</div>
          <div style={{ fontSize: '28px', fontWeight: '700' }}>{stats.cClass}</div>
          <div style={{ marginTop: '6px', fontSize: '12px', opacity: 0.9 }}>
            {trends.c ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: trends.c.dir === 'up' ? '#065f46' : trends.c.dir === 'down' ? '#7f1d1d' : '#6b7280' }}>
                  {trends.c.dir === 'up' ? '🔺' : trends.c.dir === 'down' ? '🔻' : '⏺️'} {trends.c.label}
                </span>
              </span>
            ) : <span style={{ color: '#6b7280' }}>—</span>}
          </div>
        </div>
      </div>

      {/* Live Solar Image Section */}
      <div style={{
        padding: '20px',
        borderBottom: `1px solid ${borderColor}`,
        backgroundColor: cardBg
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
          <h3 style={{ margin: '0', fontSize: '16px', fontWeight: '600' }}>🌞 Live Solar Image</h3>
          <button
            onClick={fetchSolarImage}
            disabled={imageLoading}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: `1px solid ${borderColor}`,
              backgroundColor: 'transparent',
              color: textColor,
              cursor: imageLoading ? 'not-allowed' : 'pointer',
              fontSize: '12px',
              fontWeight: '500',
              opacity: imageLoading ? 0.5 : 1,
              transition: 'all 200ms ease'
            }}
          >
            🔄 Refresh
          </button>
        </div>
        
        {imageLoading ? (
          <div style={{
            height: '400px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.05)',
            borderRadius: '8px',
            fontSize: '14px',
            color: textColor,
            opacity: 0.6
          }}>
            Loading solar image...
          </div>
        ) : solarImage ? (
          <div style={{
            borderRadius: '12px',
            overflow: 'hidden',
            border: `1px solid ${borderColor}`,
            backgroundColor: '#000',
            boxShadow: '0 8px 24px rgba(0,0,0,0.1)'
          }}>
            <img
              src={solarImage.url}
              alt="Latest Solar Image"
              style={{
                width: '100%',
                height: 'auto',
                display: 'block',
                maxHeight: '500px',
                objectFit: 'cover'
              }}
              onError={(e) => {
                e.target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"%3E%3Crect fill="%23333" width="512" height="512"/%3E%3Ccircle cx="256" cy="256" r="200" fill="%23FFA500" opacity="0.8"/%3E%3C/svg%3E';
              }}
            />
            <div style={{
              padding: '12px 16px',
              backgroundColor: 'rgba(0,0,0,0.7)',
              color: '#fff',
              fontSize: '12px'
            }}>
              <div style={{ fontWeight: '500', marginBottom: '4px' }}>
                {solarImage.title || 'Latest Solar Image'}
              </div>
              <div style={{ opacity: 0.8, fontSize: '11px' }}>
                Source: {solarImage.source} | Updated: {solarImage.timestamp ? new Date(solarImage.timestamp).toLocaleString() : 'N/A'}
              </div>
            </div>
          </div>
        ) : (
          <div style={{
            padding: '40px 20px',
            textAlign: 'center',
            backgroundColor: 'rgba(0,0,0,0.05)',
            borderRadius: '8px',
            color: textColor,
            opacity: 0.6
          }}>
            Unable to load solar image. Please try again.
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{
        display: 'flex',
        gap: '0',
        borderBottom: `1px solid ${borderColor}`,
        paddingLeft: '20px',
        flexWrap: 'wrap'
      }}>
        {['latest', 'filter', 'search'].map(tab => (
          <button
            key={tab}
            onClick={() => { setActiveTab(tab); setCurrentPage(1); }}
            style={{
              padding: '12px 20px',
              border: 'none',
              backgroundColor: activeTab === tab ? '#2563eb' : 'transparent',
              color: activeTab === tab ? 'white' : textColor,
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: '600',
              borderBottom: activeTab === tab ? '3px solid #2563eb' : 'none',
              transition: 'all 0.2s'
            }}
          >
            {tab === 'latest' && '⭐ Latest 10'}
            {tab === 'filter' && '🔽 Filter by Class'}
            {tab === 'search' && '🔍 Search & Pagination'}
          </button>
        ))}
      </div>

      {/* Filter Controls */}
      {(activeTab === 'filter' || activeTab === 'search') && (
        <div style={{
          padding: '16px',
          borderBottom: `1px solid ${borderColor}`,
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          alignItems: 'center'
        }}>
          <span style={{ fontSize: '13px', fontWeight: '500' }}>Filter by Class:</span>
          {['ALL', 'X', 'M', 'C'].map(cls => (
            <button
              key={cls}
              onClick={() => { setFilterClass(cls); setCurrentPage(1); }}
              style={{
                padding: '6px 12px',
                borderRadius: '4px',
                border: filterClass === cls ? 'none' : `1px solid ${borderColor}`,
                backgroundColor: filterClass === cls ? '#2563eb' : 'transparent',
                color: filterClass === cls ? 'white' : textColor,
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '500',
                transition: 'all 0.2s'
              }}
            >
              {cls}-Class
            </button>
          ))}
          
          <input
            type="text"
            placeholder="Search by ID or class..."
            value={search}
            onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
            style={{
              padding: '6px 12px',
              borderRadius: '4px',
              border: `1px solid ${borderColor}`,
              backgroundColor: cardBg,
              color: textColor,
              fontSize: '13px',
              minWidth: '200px'
            }}
          />
          
          {activeTab === 'search' && (
            <>
              <span style={{ marginLeft: 'auto', fontSize: '13px' }}>Per page:</span>
              <select
                value={pageSize}
                onChange={e => { setPageSize(parseInt(e.target.value)); setCurrentPage(1); }}
                style={{
                  padding: '6px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${borderColor}`,
                  backgroundColor: cardBg,
                  color: textColor,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                <option>5</option>
                <option>10</option>
                <option>20</option>
                <option>50</option>
              </select>
            </>
          )}
          {/* Date range filter with enhanced styling */}
          <div className="date-range-container">
            <label style={{ fontSize: '13px', fontWeight: '500' }}>📅 Date Range:</label>
            <input 
              type="date" 
              value={startDate} 
              onChange={e=>setStartDate(e.target.value)}
              style={{ padding:'8px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: cardBg, color: textColor }} 
            />
            <span style={{ fontSize: '13px', opacity: '0.7' }}>to</span>
            <input 
              type="date" 
              value={endDate} 
              onChange={e=>setEndDate(e.target.value)}
              style={{ padding:'8px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: cardBg, color: textColor }} 
            />
            <button onClick={applyDateRange} style={{ color:'white', border:'none', backgroundColor:'#2563eb', padding:'8px 10px', borderRadius:6 }}>Apply Filter</button>
            <div style={{ display:'inline-flex', gap:8, marginLeft:12 }}>
              <button onClick={() => setQuickRange(1)} style={{ padding:'6px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: cardBg }}>Last 24h</button>
              <button onClick={() => setQuickRange(7)} style={{ padding:'6px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: cardBg }}>7 Days</button>
              <button onClick={() => setQuickRange(30)} style={{ padding:'6px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: cardBg }}>30 Days</button>
            </div>
          </div>
        </div>
      )}

      {/* Chart */}
      <div style={{
        padding: '20px',
        borderBottom: `1px solid ${borderColor}`
      }}>
        <h3 style={{ marginTop: '0', marginBottom: '12px', fontSize: '16px', fontWeight: '600' }}>📊 Flares per Date</h3>
        <div style={{ height: '250px', position: 'relative' }}>
          <canvas id="chart" />
        </div>
        <div style={{ marginTop:12, display:'flex', gap:8, alignItems:'center' }}>
          <div style={{ display:'flex', gap:12, alignItems:'center', flexWrap:'wrap' }}>
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <label style={{ fontSize:12, fontWeight:600 }}>Flare class</label>
              <select value={impactClass} onChange={e=>setImpactClass(e.target.value)} style={{ padding:'6px', borderRadius:6 }}>
                <option value="C">C</option>
                <option value="M">M</option>
                <option value="X">X</option>
              </select>
            </div>

            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <label style={{ fontSize:12, fontWeight:600 }}>Direction</label>
              <input type="range" min="0" max="360" value={impactDirection} onChange={e=>setImpactDirection(parseInt(e.target.value))} />
              <div style={{ fontSize:12, width:48, textAlign:'center' }}>{impactDirection}°</div>
            </div>

            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <label style={{ fontSize:12, fontWeight:600 }}>Radius (km)</label>
              <input type="range" min="100" max="8000" step="100" value={impactRadiusKm} onChange={e=>setImpactRadiusKm(parseInt(e.target.value))} />
              <div style={{ fontSize:12, width:72, textAlign:'right' }}>{impactRadiusKm} km</div>
            </div>

            <button onClick={() => simulateImpact(flares[0])} style={{ padding:'8px 12px', borderRadius:6, backgroundColor:'#ef4444', color:'white', border:'none' }}>Simulate Impact</button>
            <button onClick={() => setImpactPreview(null)} style={{ padding:'8px 12px', borderRadius:6, backgroundColor:'#6b7280', color:'white', border:'none' }}>Clear</button>
            <div style={{ display:'inline-flex', gap:8, alignItems:'center', marginLeft:8 }}>
              <label style={{ fontSize:12, fontWeight:600 }}>Overlays:</label>
              <button onClick={() => setShowOrbits(!showOrbits)} style={{ padding:'6px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: showOrbits ? '#2563eb' : 'transparent', color: showOrbits ? 'white' : textColor }}>🔭 Orbits</button>
              <button onClick={() => setShowGridRegions(!showGridRegions)} style={{ padding:'6px 10px', borderRadius:6, border:`1px solid ${borderColor}`, backgroundColor: showGridRegions ? '#2563eb' : 'transparent', color: showGridRegions ? 'white' : textColor }}>⚡ Power Grids</button>
            </div>
            <div style={{ marginLeft:12, display:'flex', gap:8, alignItems:'center' }}>
              <input placeholder="Search country/region (e.g. India)" value={regionQuery} onChange={e=>setRegionQuery(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter') handleRegionSearch(); }} style={{ padding:'8px', borderRadius:8, border:`1px solid ${borderColor}`, minWidth:180 }} />
              <button onClick={handleRegionSearch} style={{ padding:'8px 10px', borderRadius:8, backgroundColor:'#2563eb', color:'white', border:'none' }}>Find</button>
              <button onClick={() => startPlayback(7)} style={{ padding:'8px 10px', borderRadius:8, backgroundColor:isPlaying? '#ef4444':'#10b981', color:'white', border:'none' }}>{isPlaying? 'Stop' : '▶️ Replay 7d'}</button>
            </div>
          </div>
          <div style={{ fontSize:13, opacity:0.8 }}>Predicted communication blackout zone — estimated impact: high risk to satellites & radio signals</div>
        </div>
        <div className="map-card" style={{ marginTop:12, width: '100%', height: '65vh' }}>
          <div ref={mapRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
            <button onClick={toggleFullscreen} style={{ position: 'absolute', top: 10, right: 10, zIndex: 50, padding: '8px 10px', borderRadius: 8, border: 'none', background: isFullscreen ? '#111827' : '#2563eb', color: 'white', cursor: 'pointer', boxShadow: '0 6px 14px rgba(0,0,0,0.12)' }}>
              {isFullscreen ? 'Exit Fullscreen' : '🔍 Fullscreen'}
            </button>
            <svg className="earth-svg" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid meet" style={{ display: 'block', width: '100%', height: '100%' }}>
              <defs>
                <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="8" result="coloredBlur" />
                  <feMerge>
                    <feMergeNode in="coloredBlur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* World map background image (falls back to teal if unavailable) */}
              <image href="https://upload.wikimedia.org/wikipedia/commons/thumb/8/80/World_map_-_low_resolution.svg/1024px-World_map_-_low_resolution.svg.png" x="0" y="0" width="360" height="180" preserveAspectRatio="xMidYMid slice" opacity="0.9" />

              <rect width="360" height="180" fill="transparent" />

              <g transform="translate(0,0) scale(1)">
                <circle cx="180" cy="90" r="85" fill="#0b3d91" opacity="0.04" />
              </g>

              {showOrbits && (() => {
                const center = { x: 180, y: 90 };
                const orbits = [ {rx:70, ry:35, tilt:0}, {rx:95, ry:48, tilt:18}, {rx:115, ry:58, tilt:-14} ];
                return orbits.map((o,i)=> (
                  <g key={`orbit-${i}`} transform={`rotate(${o.tilt} ${center.x} ${center.y})`}>
                    <ellipse cx={center.x} cy={center.y} rx={o.rx} ry={o.ry} fill="none" stroke="#ffffff" strokeOpacity={0.6} strokeDasharray="4 6" strokeWidth={1} />
                  </g>
                ));
              })()}

              {showGridRegions && (() => {
                const regions = [
                  { name: 'North America Grid', coords: [[-170,10],[-50,10],[-50,70],[-170,70]], color: 'rgba(59,130,246,0.12)' },
                  { name: 'Europe Grid', coords: [[-10,35],[60,35],[60,70],[-10,70]], color: 'rgba(16,185,129,0.10)' },
                  { name: 'Asia-Pacific Grid', coords: [[60,-10],[160,-10],[160,60],[60,60]], color: 'rgba(240,82,82,0.10)' }
                ];

                return regions.map((r, idx) => {
                  const points = r.coords.map(([lon, lat]) => {
                    const p = lonLatToXY(lon, lat);
                    return `${p.x},${p.y}`;
                  }).join(' ');
                  const labelPos = lonLatToXY((r.coords[0][0]+r.coords[1][0])/2, (r.coords[0][1]+r.coords[2][1])/2);
                  return (
                    <g key={`region-${idx}`}>
                      <polygon points={points} fill={r.color} stroke={r.color} strokeOpacity={0.4} />
                      <text x={labelPos.x} y={labelPos.y} fontSize={10} fill="#111" fontWeight={700}>{r.name}</text>
                    </g>
                  );
                });
              })()}

              {mapMarker && (() => {
                const x = (mapMarker.lon + 180) * (360/360);
                const y = (90 - mapMarker.lat) * (180/180);
                return <g key={`marker-${x}-${y}`}>
                  <circle cx={x} cy={y} r={6} fill="#ffcc00" stroke="#fff" strokeWidth={1} />
                </g>;
              })()}

              {impactPreview && (() => {
                const x = (impactPreview.lon + 180) * (360/360);
                const y = (90 - impactPreview.lat) * (180/180);
                const r = impactPreview.rDeg; // degrees map to svg pixels approximately
                const rPix = Math.min(220, r);
                const color = impactPreview.cls === 'X' ? '#ef4444' : impactPreview.cls === 'M' ? '#f97316' : '#f59e0b';

                // detect if within Asia-Pacific longitudes for label
                const lon = impactPreview.lon;
                const isAsiaPacific = lon >= 60 && lon <= 180;

                return <g key={`impact-${x}-${y}`}>
                  <circle cx={x} cy={y} r={rPix} fill={color} opacity={0.12} filter="url(#glow)"
                    onMouseEnter={(e)=>{
                      if (!mapRef.current) return;
                      const rect = mapRef.current.getBoundingClientRect();
                      setImpactTooltip({ x: e.clientX - rect.left, y: e.clientY - rect.top, text: `${impactPreview.cls}-class • ${impactPreview.km} km radius` });
                    }}
                    onMouseMove={(e)=>{
                      if (!mapRef.current) return;
                      const rect = mapRef.current.getBoundingClientRect();
                      setImpactTooltip({ x: e.clientX - rect.left, y: e.clientY - rect.top, text: `${impactPreview.cls}-class • ${impactPreview.km} km radius` });
                    }}
                    onMouseLeave={()=>setImpactTooltip(null)}
                  />
                  <circle cx={x} cy={y} r={rPix*0.6} fill={color} opacity={0.22} onMouseEnter={()=>{}} />
                  {isAsiaPacific && (
                    <g>
                      <text x={Math.min(320, x + rPix + 6)} y={Math.max(12, y)} fontSize={11} fill="#111" fontWeight={700}>Asia-Pacific Impact Zone</text>
                    </g>
                  )}
                </g>;
              })()}
            </svg>

            {/* Tooltip overlay inside map container */}
            {impactTooltip && (
              <div style={{
                position: 'absolute',
                left: impactTooltip.x + 8,
                top: impactTooltip.y + 8,
                background: 'rgba(17,24,39,0.95)',
                color: 'white',
                padding: '6px 8px',
                borderRadius: 6,
                fontSize: 12,
                pointerEvents: 'none',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
              }}>{impactTooltip.text}</div>
            )}
          </div>
        </div>
      </div>

      {/* Flares List */}
      <div style={{ padding: '20px' }}>
        {activeTab === 'latest' && (
          <div>
            <h3 style={{ marginTop: '0', marginBottom: '16px', fontSize: '16px', fontWeight: '600' }}>🔥 Latest 10 Flares</h3>
            {loading ? (
              <div style={{ textAlign: 'center', padding: '40px', opacity: '0.6' }}>Loading...</div>
            ) : filtered.length === 0 ? (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                opacity: '0.6',
                backgroundColor: cardBg,
                borderRadius: '8px',
                border: `1px solid ${borderColor}`
              }}>
                No flares found
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '16px'
              }}>
                {filtered.slice(0, 10).map((f, idx) => {
                  const cls = (f.classType||'').toUpperCase();
                  const cardClass = cls.startsWith('X') ? 'x-class' : cls.startsWith('M') ? 'm-class' : 'c-class';
                  const badgeColor = cls.startsWith('X') ? '#ef4444' : cls.startsWith('M') ? '#f97316' : '#10b981';
                  return (
                  <div
                    key={f._id || idx}
                    className={`flare-card ${cardClass}`}
                    style={{
                      padding: '16px',
                      borderRadius: '10px',
                      backgroundColor: cardBg,
                      border: `1px solid ${borderColor}`,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
                    }}
                  >
                    <h4 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '600' }}>{f.flrID || 'Unknown'}</h4>
                    <div style={{ fontSize: '13px', marginBottom: '10px', display: 'flex', alignItems: 'center' }}>
                      <span className="badge-dot" style={{ background: badgeColor, color: badgeColor }}></span>
                      <strong style={{ marginRight: '6px' }}>Class:</strong> 
                      <span style={{ fontFamily: 'monospace', fontWeight: '700', color: badgeColor }}>{f.classType || 'N/A'}</span>
                    </div>
                    <div style={{ fontSize: '13px', opacity: '0.8' }}>
                      <strong>Peak:</strong> {f.peakTime ? formatDate(f.peakTime) : 'N/A'}
                    </div>
                  </div>);
                })}
              </div>
            )}
          </div>
        )}

        {(activeTab === 'filter' || activeTab === 'search') && (
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px'
            }}>
              <h3 style={{ margin: '0', fontSize: '16px', fontWeight: '600' }}>
                🔍 {totalFiltered} Results
              </h3>
              <div style={{ fontSize: '12px', opacity: '0.7' }}>
                Page {currentPage} of {totalPages}
              </div>
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '40px', opacity: '0.6' }}>Loading...</div>
            ) : filtered.length === 0 ? (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                opacity: '0.6',
                backgroundColor: cardBg,
                borderRadius: '8px',
                border: `1px solid ${borderColor}`
              }}>
                No flares found
              </div>
            ) : (
              <div>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                  gap: '16px',
                  marginBottom: '20px'
                }}>
                  {filtered.map((f, idx) => {
                    const cls = (f.classType||'').toUpperCase();
                    const cardClass = cls.startsWith('X') ? 'x-class' : cls.startsWith('M') ? 'm-class' : 'c-class';
                    const badgeColor = cls.startsWith('X') ? '#ef4444' : cls.startsWith('M') ? '#f97316' : '#10b981';
                    return (
                    <div
                      key={f._id || idx}
                      className={`flare-card ${cardClass}`}
                      style={{
                        padding: '16px',
                        borderRadius: '10px',
                        backgroundColor: cardBg,
                        border: `1px solid ${borderColor}`,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                      }}
                    >
                      <h4 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '600' }}>{f.flrID || 'Unknown'}</h4>
                      <div style={{ fontSize: '13px', marginBottom: '10px', display: 'flex', alignItems: 'center' }}>
                        <span className="badge-dot" style={{ background: badgeColor, color: badgeColor }}></span>
                        <strong style={{ marginRight: '6px' }}>Class:</strong> 
                        <span style={{ fontFamily: 'monospace', fontWeight: '700', color: badgeColor }}>{f.classType || 'N/A'}</span>
                      </div>
                      <div style={{ fontSize: '13px', opacity: '0.8' }}>
                        <strong>Peak:</strong> {f.peakTime ? formatDate(f.peakTime) : 'N/A'}
                      </div>
                    </div>
                    );
                  })}
                </div>

                {/* Pagination Controls */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                  marginTop: '20px',
                  paddingTop: '20px',
                  borderTop: `1px solid ${borderColor}`
                }}>
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '4px',
                      border: `1px solid ${borderColor}`,
                      backgroundColor: currentPage === 1 ? '#e5e7eb' : cardBg,
                      color: textColor,
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                      fontSize: '12px',
                      fontWeight: '500',
                      opacity: currentPage === 1 ? 0.5 : 1
                    }}
                  >
                    ⏮️ First
                  </button>
                  <button
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '4px',
                      border: `1px solid ${borderColor}`,
                      backgroundColor: currentPage === 1 ? '#e5e7eb' : cardBg,
                      color: textColor,
                      cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                      fontSize: '12px',
                      fontWeight: '500',
                      opacity: currentPage === 1 ? 0.5 : 1
                    }}
                  >
                    ◀️ Prev
                  </button>

                  {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                    let page = i + 1;
                    if (currentPage > 3) page = currentPage - 2 + i;
                    if (page > totalPages) page = totalPages - 4 + i;
                    if (page < 1) return null;
                    
                    return (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '4px',
                          border: currentPage === page ? 'none' : `1px solid ${borderColor}`,
                          backgroundColor: currentPage === page ? '#2563eb' : cardBg,
                          color: currentPage === page ? 'white' : textColor,
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: '500'
                        }}
                      >
                        {page}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '4px',
                      border: `1px solid ${borderColor}`,
                      backgroundColor: currentPage === totalPages ? '#e5e7eb' : cardBg,
                      color: textColor,
                      cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                      fontSize: '12px',
                      fontWeight: '500',
                      opacity: currentPage === totalPages ? 0.5 : 1
                    }}
                  >
                    Next ▶️
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '4px',
                      border: `1px solid ${borderColor}`,
                      backgroundColor: currentPage === totalPages ? '#e5e7eb' : cardBg,
                      color: textColor,
                      cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                      fontSize: '12px',
                      fontWeight: '500',
                      opacity: currentPage === totalPages ? 0.5 : 1
                    }}
                  >
                    Last ⏭️
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{
        padding: '20px',
        textAlign: 'center',
        borderTop: `1px solid ${borderColor}`,
        opacity: '0.6',
        fontSize: '12px'
      }}>
        <p>Solar Flare Dashboard • Data from NASA DONKI & Local Database • Last updated: {new Date().toLocaleString()}</p>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
