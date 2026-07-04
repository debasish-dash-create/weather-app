import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  Search, MapPin, Cloud, CloudRain, Sun, CloudLightning, 
  CloudSnow, CloudFog, Wind, Droplets, ThermometerSun, 
  Sunrise, Sunset, Activity, Navigation, Loader2,
  AlertCircle, Moon, CloudSun, Star, Clock, Home, 
  Map as MapIcon, Settings, Compass, LayoutGrid
} from 'lucide-react';

// ==========================================
// CONFIGURATION & CONSTANTS
// ==========================================
const API_BASE = 'https://api.open-meteo.com/v1';
const GEO_API = 'https://geocoding-api.open-meteo.com/v1/search';
const AQI_API = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const WEATHER_CODES = {
  0: { description: 'Clear sky', icon: Sun, color: 'text-amber-400', gradient: 'from-blue-400 via-blue-500 to-sky-400', darkGradient: 'from-slate-900 via-indigo-950 to-slate-900' },
  1: { description: 'Mainly clear', icon: CloudSun, color: 'text-amber-300', gradient: 'from-blue-300 via-blue-400 to-sky-300', darkGradient: 'from-slate-800 via-indigo-900 to-slate-950' },
  2: { description: 'Partly cloudy', icon: CloudSun, color: 'text-slate-100', gradient: 'from-blue-200 via-slate-300 to-slate-400', darkGradient: 'from-slate-700 via-slate-800 to-slate-900' },
  3: { description: 'Overcast', icon: Cloud, color: 'text-slate-200', gradient: 'from-slate-300 via-slate-400 to-slate-500', darkGradient: 'from-slate-800 via-slate-800 to-slate-900' },
  45: { description: 'Fog', icon: CloudFog, color: 'text-slate-200', gradient: 'from-slate-300 via-slate-400 to-slate-400', darkGradient: 'from-slate-800 via-slate-700 to-slate-900' },
  48: { description: 'Rime fog', icon: CloudFog, color: 'text-slate-200', gradient: 'from-slate-300 via-slate-400 to-slate-400', darkGradient: 'from-slate-800 via-slate-700 to-slate-900' },
  51: { description: 'Light drizzle', icon: CloudRain, color: 'text-blue-300', gradient: 'from-slate-400 via-blue-300 to-slate-500', darkGradient: 'from-slate-800 via-blue-900 to-slate-900' },
  53: { description: 'Moderate drizzle', icon: CloudRain, color: 'text-blue-400', gradient: 'from-slate-400 via-blue-400 to-slate-500', darkGradient: 'from-slate-800 via-blue-900 to-slate-900' },
  55: { description: 'Dense drizzle', icon: CloudRain, color: 'text-blue-500', gradient: 'from-slate-500 via-blue-500 to-slate-600', darkGradient: 'from-slate-900 via-blue-950 to-black' },
  61: { description: 'Slight rain', icon: CloudRain, color: 'text-blue-400', gradient: 'from-slate-400 via-blue-500 to-blue-600', darkGradient: 'from-slate-800 via-blue-900 to-slate-950' },
  63: { description: 'Moderate rain', icon: CloudRain, color: 'text-blue-500', gradient: 'from-slate-500 via-blue-600 to-slate-700', darkGradient: 'from-slate-900 via-blue-950 to-black' },
  65: { description: 'Heavy rain', icon: CloudRain, color: 'text-blue-600', gradient: 'from-slate-600 via-blue-700 to-slate-800', darkGradient: 'from-slate-950 via-blue-950 to-black' },
  71: { description: 'Slight snow', icon: CloudSnow, color: 'text-white', gradient: 'from-indigo-100 via-slate-200 to-blue-100', darkGradient: 'from-slate-700 via-slate-800 to-indigo-900' },
  73: { description: 'Moderate snow', icon: CloudSnow, color: 'text-white', gradient: 'from-indigo-200 via-slate-300 to-blue-200', darkGradient: 'from-slate-800 via-slate-800 to-indigo-950' },
  75: { description: 'Heavy snow', icon: CloudSnow, color: 'text-white', gradient: 'from-slate-300 via-slate-400 to-indigo-300', darkGradient: 'from-slate-900 via-slate-900 to-black' },
  95: { description: 'Thunderstorm', icon: CloudLightning, color: 'text-purple-300', gradient: 'from-slate-600 via-purple-600 to-slate-800', darkGradient: 'from-slate-900 via-purple-950 to-black' },
};

const FALLBACK_WEATHER = { description: 'Unknown', icon: Cloud, color: 'text-slate-400', gradient: 'from-slate-400 to-slate-500', darkGradient: 'from-slate-800 to-slate-900' };

// ==========================================
// UTILITIES & CUSTOM HOOKS
// ==========================================
const formatTime = (dateString) => new Date(dateString).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const formatHour = (dateString) => new Date(dateString).toLocaleTimeString('en-US', { hour: 'numeric' });
const formatDate = (dateString) => new Date(dateString).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

function useDebounce(value, delay) {
  const [debouncedValue, setDebouncedValue] = useState(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

function useLocalStorage(key, initialValue) {
  const [storedValue, setStoredValue] = useState(() => {
    if (typeof window === "undefined") return initialValue;
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      return initialValue;
    }
  });
  const setValue = (value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      if (typeof window !== "undefined") window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };
  return [storedValue, setValue];
}

// Custom Hook for API with built-in sessionStorage caching
function useWeatherAPI(lat, lon) {
  const [data, setData] = useState({ weather: null, aqi: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    if (!lat || !lon) return;
    setLoading(true);
    setError(null);
    try {
      const cacheKey = `weather_data_${lat}_${lon}`;
      const cached = sessionStorage.getItem(cacheKey);
      
      if (cached) {
        const { timestamp, payload } = JSON.parse(cached);
        // Cache valid for 15 minutes
        if (Date.now() - timestamp < 15 * 60 * 1000) {
          setData(payload);
          setLoading(false);
          return;
        }
      }

      const weatherParams = new URLSearchParams({
        latitude: lat, longitude: lon,
        current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,visibility,wind_speed_10m,wind_direction_10m',
        hourly: 'temperature_2m,precipitation_probability,weather_code,wind_speed_10m',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max',
        timezone: 'auto'
      });
      const aqiParams = new URLSearchParams({
        latitude: lat, longitude: lon,
        current: 'us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone',
        timezone: 'auto'
      });

      const [weatherRes, aqiRes] = await Promise.all([
        fetch(`${API_BASE}/forecast?${weatherParams}`),
        fetch(`${AQI_API}?${aqiParams}`)
      ]);

      if (!weatherRes.ok || !aqiRes.ok) throw new Error('API Request Failed');
      
      const payload = {
        weather: await weatherRes.json(),
        aqi: await aqiRes.json()
      };

      sessionStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), payload }));
      setData(payload);
    } catch (err) {
      setError('Unable to fetch weather data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [lat, lon]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { ...data, loading, error, refetch: fetchData };
}


// ==========================================
// UI COMPONENTS
// ==========================================

const GlassCard = ({ children, className = "", noPadding = false }) => (
  <div className={`relative overflow-hidden bg-white/10 dark:bg-black/20 backdrop-blur-2xl border border-white/30 dark:border-white/10 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.1)] transition-all duration-300 hover:bg-white/20 dark:hover:bg-black/30 group ${noPadding ? '' : 'p-6'} ${className}`}>
    <div className="absolute inset-0 rounded-3xl pointer-events-none border border-white/20 dark:border-white/5 mix-blend-overlay"></div>
    <div className="relative z-10 h-full">{children}</div>
  </div>
);

const SectionHeader = ({ icon: Icon, title, extra }) => (
  <div className="flex items-center justify-between mb-5">
    <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-semibold text-sm uppercase tracking-wider">
      <Icon size={18} className="opacity-70" />
      {title}
    </div>
    {extra && <div className="text-sm font-medium">{extra}</div>}
  </div>
);

// High-end SVG Visualizations (Memoized to prevent re-renders)
const HourlyLineChart = React.memo(({ data }) => {
  if (!data?.length) return null;
  const width = Math.max(800, data.length * 70);
  const height = 140;
  const padding = 30;
  
  const temps = data.map(d => d.temp);
  const minTemp = Math.min(...temps);
  const maxTemp = Math.max(...temps);
  const range = (maxTemp - minTemp) || 1;

  const getX = (index) => padding + index * ((width - padding * 2) / (data.length - 1));
  const getY = (temp) => height - padding - ((temp - minTemp) / range) * (height - padding * 2.5);

  const pathData = data.map((d, i) => {
    const x = getX(i);
    const y = getY(d.temp);
    if (i === 0) return `M ${x},${y}`;
    const prevX = getX(i - 1);
    const prevY = getY(data[i - 1].temp);
    const cpX1 = prevX + (x - prevX) / 2;
    return `C ${cpX1},${prevY} ${cpX1},${y} ${x},${y}`;
  }).join(' ');

  return (
    <div className="overflow-x-auto no-scrollbar -mx-6 px-6 touch-pan-x cursor-grab active:cursor-grabbing">
      <div style={{ width: `${width}px`, position: 'relative', height: '240px' }}>
        <svg width="100%" height={height} className="overflow-visible absolute top-12">
          <defs>
            <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="50%" stopColor="#c084fc" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
            <linearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${pathData} L ${getX(data.length - 1)},${height} L ${getX(0)},${height} Z`} fill="url(#fillGrad)" />
          <path d={pathData} fill="none" stroke="url(#lineGrad)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="drop-shadow-[0_4px_6px_rgba(0,0,0,0.2)]" />
          
          {data.map((d, i) => (
            <g key={i} transform={`translate(${getX(i)}, ${getY(d.temp)})`}>
              <circle r="5" fill="currentColor" className="text-white dark:text-slate-900" strokeWidth="2.5" stroke="#8b5cf6" />
              <text y="-16" textAnchor="middle" className="fill-slate-800 dark:fill-white font-bold text-[15px] drop-shadow-sm">{Math.round(d.temp)}°</text>
            </g>
          ))}
        </svg>

        <div className="absolute top-[160px] left-0 w-full flex justify-between px-[30px]">
          {data.map((hour, i) => {
            const wInfo = WEATHER_CODES[hour.code] || FALLBACK_WEATHER;
            const Icon = wInfo.icon;
            return (
              <div key={i} className="flex flex-col items-center justify-center absolute transform -translate-x-1/2" style={{ left: `${(i / (data.length - 1)) * 100}%` }}>
                <Icon size={26} className={`${wInfo.color} drop-shadow-md mb-2`} />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{hour.time}</span>
                {hour.pop > 20 && <span className="text-[11px] text-blue-500 font-bold mt-1 bg-blue-500/10 px-2 py-0.5 rounded-full">{hour.pop}%</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

const SunArc = ({ sunrise, sunset }) => {
  const now = new Date().getTime();
  const rise = new Date(sunrise).getTime();
  const set = new Date(sunset).getTime();
  
  let progress = 0;
  if (now > rise && now < set) progress = (now - rise) / (set - rise);
  else if (now >= set) progress = 1;

  const radius = 90;
  const cx = 110;
  const cy = 100;
  const angle = Math.PI + (progress * Math.PI); 
  const sunX = cx + radius * Math.cos(angle);
  const sunY = cy + radius * Math.sin(angle);

  return (
    <div className="flex flex-col items-center w-full">
      <svg width="220" height="120" className="overflow-visible">
        <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 6" className="text-slate-300 dark:text-slate-700" />
        {progress > 0 && (
          <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${sunX} ${sunY}`} fill="none" stroke="#f59e0b" strokeWidth="4" className="drop-shadow-[0_0_8px_rgba(245,158,11,0.5)]" />
        )}
        {progress > 0 && progress < 1 && (
          <circle cx={sunX} cy={sunY} r="10" fill="#f59e0b" stroke="white" strokeWidth="3" className="drop-shadow-xl" />
        )}
        <line x1="0" y1={cy} x2="220" y2={cy} stroke="currentColor" strokeWidth="2" className="text-slate-300 dark:text-slate-600" />
      </svg>
      <div className="flex justify-between w-full mt-3 px-2 text-sm font-bold text-slate-700 dark:text-slate-200">
        <div className="text-left">{formatTime(sunrise)} <span className="block text-xs font-medium text-slate-500">Sunrise</span></div>
        <div className="text-right">{formatTime(sunset)} <span className="block text-xs font-medium text-slate-500">Sunset</span></div>
      </div>
    </div>
  );
};

const UVGauge = ({ value }) => {
  const clampedValue = Math.min(value || 0, 11);
  const percentage = (clampedValue / 11) * 100;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * (circumference / 2);

  let color = '#34d399'; 
  let label = 'Low';
  if (value >= 3) { color = '#fbbf24'; label = 'Moderate'; }
  if (value >= 6) { color = '#f97316'; label = 'High'; }
  if (value >= 8) { color = '#ef4444'; label = 'Very High'; }
  if (value >= 11) { color = '#a855f7'; label = 'Extreme'; }

  return (
    <div className="relative flex flex-col items-center justify-center h-full pt-4">
      <svg width="140" height="80" className="transform rotate-180 overflow-visible">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="currentColor" strokeWidth="14" className="text-slate-200 dark:text-slate-800" strokeDasharray={circumference} strokeDashoffset={circumference / 2} />
        <circle cx="70" cy="70" r={radius} fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} className="transition-all duration-1000 ease-out drop-shadow-lg" />
      </svg>
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 translate-y-[-10%] text-center">
        <div className="text-4xl font-black drop-shadow-sm">{Math.round(value || 0)}</div>
      </div>
      <div className="mt-4 text-center font-semibold text-slate-700 dark:text-slate-300 bg-white/20 dark:bg-black/20 px-3 py-1 rounded-full text-sm backdrop-blur-md">
        {label}
      </div>
    </div>
  );
};

const WindCompass = ({ speed, direction }) => {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-6 pt-2">
      <div className="relative w-28 h-28 rounded-full border-4 border-white/40 dark:border-slate-700/50 flex items-center justify-center bg-white/10 dark:bg-black/20 shadow-inner">
        <div className="absolute inset-0 flex items-center justify-center text-slate-400 font-bold">
          <span className="absolute top-2 text-[10px]">N</span>
          <span className="absolute bottom-2 text-[10px]">S</span>
          <span className="absolute right-2 text-[10px]">E</span>
          <span className="absolute left-2 text-[10px]">W</span>
        </div>
        <div className="relative w-full h-full transition-transform duration-1000 ease-out" style={{ transform: `rotate(${direction || 0}deg)` }}>
          <div className="absolute top-0 left-1/2 transform -translate-x-1/2 -translate-y-2 flex flex-col items-center drop-shadow-md">
             <div className="w-0 h-0 border-l-[8px] border-r-[8px] border-b-[20px] border-l-transparent border-r-transparent border-b-blue-500"></div>
             <div className="w-1.5 h-12 bg-gradient-to-b from-blue-400 to-transparent rounded-full mt-1"></div>
          </div>
        </div>
        <div className="absolute w-4 h-4 bg-white dark:bg-slate-900 border-4 border-blue-500 rounded-full shadow-lg z-10"></div>
      </div>
      <div className="text-center">
        <div className="text-3xl font-black tracking-tight">{speed} <span className="text-lg font-semibold text-slate-500">km/h</span></div>
      </div>
    </div>
  );
};

const WeatherMap = React.memo(({ lat, lon, isDark }) => {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const markerInstance = useRef(null);

  useEffect(() => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const initMap = () => {
      if (!mapRef.current || !window.L) return;
      if (!mapInstance.current) {
        mapInstance.current = window.L.map(mapRef.current, { zoomControl: false }).setView([lat, lon], 10);
        window.L.control.zoom({ position: 'bottomright' }).addTo(mapInstance.current);
        const tileUrl = isDark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
        window.L.tileLayer(tileUrl, { attribution: '&copy; OpenStreetMap' }).addTo(mapInstance.current);
        
        const customIcon = window.L.divIcon({
          className: 'bg-transparent',
          html: `<div class="relative flex h-6 w-6"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span><span class="relative inline-flex rounded-full h-6 w-6 bg-blue-500 border-2 border-white shadow-lg"></span></div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        markerInstance.current = window.L.marker([lat, lon], { icon: customIcon }).addTo(mapInstance.current);
      } else {
        mapInstance.current.setView([lat, lon], 10);
        if (markerInstance.current) markerInstance.current.setLatLng([lat, lon]);
      }
    };

    if (window.L) initMap();
    else {
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = initMap;
      document.body.appendChild(script);
    }
  }, [lat, lon, isDark]);

  return <div ref={mapRef} className="w-full h-full absolute inset-0 z-0 bg-slate-200 dark:bg-slate-800" />;
});


// ==========================================
// MAIN APP COMPONENT
// ==========================================
export default function App() {
  const [location, setLocation] = useLocalStorage('atmos_loc', { lat: 40.7128, lon: -74.0060, name: 'New York', country: 'United States' });
  const [favorites, setFavorites] = useLocalStorage('atmos_fav', []);
  const [darkMode, setDarkMode] = useLocalStorage('atmos_theme', true);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const debouncedSearch = useDebounce(searchQuery, 400);
  const [activeTab, setActiveTab] = useState('home'); // For mobile bottom nav

  const { weather, aqi, loading, error, refetch } = useWeatherAPI(location.lat, location.lon);

  // Sync theme
  useEffect(() => {
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  // Geocoding Search
  useEffect(() => {
    const fetchCities = async () => {
      if (debouncedSearch.length < 2) { setSearchResults([]); return; }
      setIsSearching(true);
      try {
        const res = await fetch(`${GEO_API}?name=${debouncedSearch}&count=5&language=en&format=json`);
        const data = await res.json();
        setSearchResults(data.results || []);
      } catch (err) {
        console.error('Search error', err);
      } finally {
        setIsSearching(false);
      }
    };
    fetchCities();
  }, [debouncedSearch]);

  const handleLocationSelect = (city) => {
    setLocation({ lat: city.latitude, lon: city.longitude, name: city.name, country: city.country });
    setSearchQuery('');
    setSearchResults([]);
    setActiveTab('home');
  };

  const getUserLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude: lat, longitude: lon } = pos.coords;
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
            const data = await res.json();
            const name = data.address.city || data.address.town || data.address.village || 'Local';
            setLocation({ lat, lon, name, country: data.address.country });
          } catch (e) {
            setLocation({ lat, lon, name: 'Local', country: '' });
          }
        },
        () => alert('Location access denied.')
      );
    }
  };

  // Process data for UI
  const current = weather?.current;
  const daily = weather?.daily;
  const hourly = weather?.hourly;
  const wCode = current?.weather_code ?? 0;
  const wInfo = WEATHER_CODES[wCode] || FALLBACK_WEATHER;
  const CurrentIcon = wInfo.icon;
  const isDay = current?.is_day === 1;

  const hourlyData = useMemo(() => {
    if (!hourly) return [];
    const now = Date.now();
    const data = [];
    for (let i = 0; i < hourly.time.length; i++) {
      const time = new Date(hourly.time[i]).getTime();
      if (time >= now - 3600000 && data.length < 24) {
        data.push({
          time: formatHour(hourly.time[i]),
          temp: hourly.temperature_2m[i],
          code: hourly.weather_code[i],
          pop: hourly.precipitation_probability[i]
        });
      }
    }
    return data;
  }, [hourly]);

  const bgGradient = isDay ? wInfo.gradient : wInfo.darkGradient;

  return (
    <div className={`min-h-screen font-sans transition-colors duration-1000 flex ${darkMode ? 'text-slate-100 bg-slate-950' : 'text-slate-900 bg-slate-50'}`}>
      
      {/* Immersive Animated Background */}
      <div className={`fixed inset-0 z-0 bg-gradient-to-br ${bgGradient} opacity-70 dark:opacity-50 transition-colors duration-[2000ms]`} />
      <div className="fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-transparent via-black/5 to-black/40 dark:via-black/50 dark:to-black/90 pointer-events-none" />

      {/* DESKTOP SIDEBAR (1024px+) */}
      <aside className="hidden lg:flex flex-col w-24 xl:w-64 fixed inset-y-0 left-0 bg-white/10 dark:bg-black/20 backdrop-blur-3xl border-r border-white/20 z-50 py-8 px-4 shadow-2xl transition-all duration-300">
        <div className="flex items-center justify-center xl:justify-start gap-3 px-2 mb-12">
          <div className="bg-gradient-to-br from-blue-400 to-indigo-600 text-white p-2.5 rounded-2xl shadow-lg shadow-blue-500/30">
            <CloudLightning size={28} strokeWidth={2.5} />
          </div>
          <span className="hidden xl:block text-2xl font-black tracking-tight drop-shadow-md">Atmos</span>
        </div>
        
        <nav className="flex flex-col gap-4 flex-1">
          {[
            { icon: LayoutGrid, label: 'Dashboard', id: 'home' },
            { icon: MapIcon, label: 'Radar Map', id: 'map' },
            { icon: Star, label: 'Saved Cities', id: 'saved' },
            { icon: Settings, label: 'Settings', id: 'settings' }
          ].map((item) => (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex items-center gap-4 px-4 py-3 rounded-2xl transition-all group ${activeTab === item.id ? 'bg-white/20 dark:bg-white/10 shadow-inner border border-white/10' : 'hover:bg-white/10 dark:hover:bg-white/5'}`}>
              <item.icon size={22} className={`${activeTab === item.id ? 'text-blue-500 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'} transition-colors`} />
              <span className={`hidden xl:block font-semibold ${activeTab === item.id ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'} transition-colors`}>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="relative z-10 w-full lg:ml-24 xl:ml-64 flex flex-col min-h-screen">
        
        {/* TOP HEADER (Search & Controls) */}
        <header className="px-4 md:px-8 py-6 flex flex-col md:flex-row items-center justify-between gap-4 max-w-[1600px] w-full mx-auto">
          {/* Mobile Only Logo */}
          <div className="lg:hidden flex items-center self-start gap-2 mb-2">
            <CloudLightning size={24} className="text-blue-500" />
            <span className="text-xl font-bold">Atmos</span>
          </div>

          <div className="relative w-full md:max-w-md xl:max-w-lg z-50">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search size={18} className="text-slate-400" />
            </div>
            <input
              type="text"
              placeholder="Search for cities..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/30 dark:bg-black/30 backdrop-blur-xl border border-white/40 dark:border-white/10 rounded-full py-3.5 pl-12 pr-12 focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-sm font-medium placeholder:text-slate-500 dark:placeholder:text-slate-400 transition-all"
            />
            <button onClick={getUserLocation} className="absolute inset-y-0 right-2 px-2 flex items-center hover:text-blue-500 transition-colors" title="Locate Me">
               <Navigation size={18} className="text-slate-500" />
            </button>
            
            {/* Search Dropdown */}
            {searchResults.length > 0 && (
              <div className="absolute top-full mt-2 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-3xl border border-white/20 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
                {searchResults.map((city, idx) => (
                  <button key={idx} onClick={() => handleLocationSelect(city)} className="w-full text-left px-5 py-4 hover:bg-slate-100/50 dark:hover:bg-slate-800/50 transition-colors border-b border-slate-200/50 dark:border-slate-800/50 last:border-0 flex items-center gap-3">
                    <MapPin size={18} className="text-blue-500" />
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-200">{city.name}</div>
                      <div className="text-xs text-slate-500">{city.admin1}{city.admin1 && ', '} {city.country}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="hidden md:flex items-center gap-4">
            <button onClick={() => setDarkMode(!darkMode)} className="p-3.5 rounded-full bg-white/20 dark:bg-black/30 backdrop-blur-xl border border-white/30 dark:border-white/10 hover:scale-105 transition-all shadow-sm">
              {darkMode ? <Sun size={20} className="text-amber-400" /> : <Moon size={20} className="text-indigo-600" />}
            </button>
          </div>
        </header>

        {/* DASHBOARD CONTENT */}
        <div className="flex-1 px-4 md:px-8 pb-24 lg:pb-8 max-w-[1600px] w-full mx-auto">
          {loading ? (
            <div className="flex items-center justify-center h-[60vh]">
              <Loader2 size={48} className="animate-spin text-blue-500 opacity-50" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-center h-[60vh]">
              <GlassCard className="text-center p-10 max-w-md">
                <AlertCircle size={64} className="mx-auto mb-4 text-rose-500 opacity-80" />
                <h2 className="text-xl font-bold mb-2">Something went wrong</h2>
                <p className="text-slate-600 dark:text-slate-400">{error}</p>
                <button onClick={refetch} className="mt-6 px-6 py-2.5 bg-blue-500 text-white rounded-full font-bold shadow-lg shadow-blue-500/30">Retry</button>
              </GlassCard>
            </div>
          ) : (
            <div className="flex flex-col xl:flex-row gap-6">
              
              {/* LEFT COLUMN: Hero & Hourly */}
              <div className={`flex-1 flex flex-col gap-6 ${activeTab !== 'home' && 'hidden lg:flex'}`}>
                
                {/* Hero Card */}
                <GlassCard className="relative overflow-visible flex flex-col md:flex-row items-center justify-between p-8 md:p-12 gap-8">
                  <div className="flex flex-col items-center md:items-start text-center md:text-left z-10 w-full md:w-1/2">
                    <div className="flex items-center justify-between w-full md:w-auto md:gap-4 mb-2">
                       <div>
                         <h1 className="text-4xl md:text-5xl font-black tracking-tight drop-shadow-md">{location.name}</h1>
                         <p className="text-lg font-semibold text-slate-700 dark:text-slate-300 mt-1">{location.country}</p>
                       </div>
                       <button onClick={() => {
                          const isFav = favorites.find(f => f.name === location.name);
                          if (isFav) setFavorites(favorites.filter(f => f.name !== location.name));
                          else setFavorites([...favorites, location]);
                       }} className="p-3 md:hidden rounded-full bg-white/20 dark:bg-black/20">
                          <Star size={24} className={favorites.find(f => f.name === location.name) ? 'fill-yellow-400 text-yellow-400' : 'text-slate-400'} />
                       </button>
                    </div>
                    
                    <div className="mt-8 flex items-start">
                      <span className="text-[clamp(5rem,12vw,9rem)] font-light tracking-tighter leading-none drop-shadow-lg">
                        {Math.round(current?.temperature_2m)}
                      </span>
                      <span className="text-4xl md:text-6xl font-light mt-2 md:mt-4">°</span>
                    </div>
                    <p className="text-2xl font-bold mt-4 capitalize drop-shadow-sm">{wInfo.description}</p>
                    <p className="text-lg font-medium text-slate-700 dark:text-slate-300 mt-1 bg-white/20 dark:bg-black/20 px-4 py-1.5 rounded-full backdrop-blur-md">
                      Feels like {Math.round(current?.apparent_temperature)}°
                    </p>
                  </div>

                  <div className="relative w-full md:w-1/2 flex justify-center items-center">
                    <div className={`absolute w-48 h-48 md:w-64 md:h-64 blur-[80px] rounded-full ${wInfo.color} opacity-40 animate-pulse`}></div>
                    <CurrentIcon size={200} strokeWidth={1} className={`relative z-10 drop-shadow-[0_20px_30px_rgba(0,0,0,0.3)] ${wInfo.color}`} />
                  </div>
                </GlassCard>

                {/* Hourly Line Chart */}
                <GlassCard noPadding className="pb-4">
                  <div className="p-6 pb-2">
                    <SectionHeader icon={Clock} title="24-Hour Forecast" />
                  </div>
                  <HourlyLineChart data={hourlyData} />
                </GlassCard>

                {/* Highlights Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                  <GlassCard className="col-span-2 flex flex-col">
                    <SectionHeader icon={Wind} title="Wind Conditions" />
                    <div className="flex-1"><WindCompass speed={current?.wind_speed_10m} direction={current?.wind_direction_10m} /></div>
                  </GlassCard>
                  <GlassCard className="col-span-2 flex flex-col">
                    <SectionHeader icon={Sun} title="Sun Trajectory" />
                    <div className="flex-1 flex items-center justify-center"><SunArc sunrise={daily?.sunrise[0]} sunset={daily?.sunset[0]} /></div>
                  </GlassCard>
                  <GlassCard className="col-span-2 md:col-span-1 aspect-square md:aspect-auto flex flex-col justify-between">
                    <SectionHeader icon={ThermometerSun} title="UV Index" />
                    <div className="flex-1"><UVGauge value={daily?.uv_index_max[0]} /></div>
                  </GlassCard>
                  <GlassCard className="col-span-2 md:col-span-1 aspect-square md:aspect-auto flex flex-col justify-between">
                    <SectionHeader icon={Droplets} title="Humidity" />
                    <div className="flex flex-col h-full justify-end pb-4">
                       <div className="text-6xl font-light tracking-tight">{current?.relative_humidity_2m}<span className="text-3xl">%</span></div>
                       <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 mt-2">Dew point: {Math.round(current?.temperature_2m - ((100 - current?.relative_humidity_2m)/5))}°</p>
                    </div>
                  </GlassCard>
                  <GlassCard className="col-span-2 md:col-span-2 flex flex-col justify-between">
                    <SectionHeader icon={CloudFog} title="Air Quality Index" />
                    {aqi ? (
                      <div className="flex flex-col pb-4 h-full justify-end">
                         <div className="flex items-end gap-3 mb-4">
                           <div className="text-6xl font-light tracking-tight leading-none">{aqi.current.us_aqi}</div>
                           <div className="text-lg font-bold mb-1">
                              {aqi.current.us_aqi <= 50 ? 'Good' : aqi.current.us_aqi <= 100 ? 'Moderate' : 'Unhealthy'}
                           </div>
                         </div>
                         <div className="w-full bg-slate-300/50 dark:bg-slate-700/50 h-3 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-emerald-400 via-yellow-400 to-red-500" style={{width: `${Math.min((aqi.current.us_aqi / 300)*100, 100)}%`}}></div>
                         </div>
                      </div>
                    ) : <Loader2 className="animate-spin" />}
                  </GlassCard>
                </div>
              </div>

              {/* RIGHT COLUMN: 7-Day & Map */}
              <div className={`w-full xl:w-[450px] flex-shrink-0 flex flex-col gap-6 ${activeTab !== 'home' && activeTab !== 'map' ? 'hidden lg:flex' : ''}`}>
                
                {/* 7-Day Forecast list */}
                <GlassCard>
                  <SectionHeader icon={LayoutGrid} title="7-Day Forecast" />
                  <div className="space-y-2 mt-4">
                    {daily?.time.map((date, i) => {
                      if (i === 0) return null;
                      const dayWInfo = WEATHER_CODES[daily.weather_code[i]] || FALLBACK_WEATHER;
                      const DayIcon = dayWInfo.icon;
                      
                      return (
                        <div key={date} className="flex items-center justify-between py-3.5 px-4 rounded-2xl bg-white/5 dark:bg-black/10 hover:bg-white/20 dark:hover:bg-black/30 transition-colors group cursor-pointer border border-transparent hover:border-white/10">
                          <span className="w-16 font-bold text-slate-800 dark:text-slate-200">
                            {i === 1 ? 'Tmrw' : formatDate(date).split(',')[0]}
                          </span>
                          <div className="flex items-center gap-3 w-24 justify-center">
                            <DayIcon size={24} className={`${dayWInfo.color} drop-shadow-md group-hover:scale-110 transition-transform`} />
                            {daily.precipitation_probability_max[i] > 20 && (
                              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full">{daily.precipitation_probability_max[i]}%</span>
                            )}
                          </div>
                          <div className="flex items-center justify-end gap-4 w-32">
                            <span className="font-bold text-lg w-8 text-right">{Math.round(daily.temperature_2m_max[i])}°</span>
                            <div className="w-12 h-2 rounded-full bg-slate-300/50 dark:bg-slate-700/50 overflow-hidden hidden sm:block">
                               <div className="h-full bg-gradient-to-r from-blue-400 to-amber-400 w-full"></div>
                            </div>
                            <span className="font-semibold text-slate-500 dark:text-slate-400 w-8 text-right">{Math.round(daily.temperature_2m_min[i])}°</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </GlassCard>

                {/* Radar Map Block */}
                <div className={`flex-1 min-h-[400px] ${activeTab === 'home' ? 'hidden xl:block' : ''}`}>
                   <GlassCard className="p-2 h-full flex flex-col relative">
                      <div className="absolute top-6 left-6 z-10 bg-white/90 dark:bg-black/80 backdrop-blur-xl px-4 py-2 rounded-2xl border border-white/20 flex items-center gap-2 shadow-xl font-bold">
                         <MapIcon size={18} className="text-blue-500" />
                         Regional Radar
                      </div>
                      <div className="flex-1 rounded-[1.5rem] overflow-hidden relative shadow-inner">
                         <WeatherMap lat={location.lat} lon={location.lon} isDark={darkMode} />
                      </div>
                   </GlassCard>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* MOBILE BOTTOM NAVIGATION (Visible only < 1024px) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-3xl border-t border-slate-200/50 dark:border-slate-800/50 pb-safe z-50 shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
        <div className="flex justify-around items-center px-2 py-2">
           {[
             { icon: LayoutGrid, label: 'Home', id: 'home' },
             { icon: MapIcon, label: 'Radar', id: 'map' },
             { icon: Star, label: 'Saved', id: 'saved' }
           ].map((item) => (
             <button key={item.id} onClick={() => setActiveTab(item.id)} className="relative flex flex-col items-center gap-1 p-2 w-20 transition-colors">
                {activeTab === item.id && (
                  <div className="absolute inset-0 bg-blue-500/10 dark:bg-blue-500/20 rounded-2xl -z-10 animate-pulse"></div>
                )}
                <item.icon size={26} strokeWidth={activeTab === item.id ? 2.5 : 2} className={activeTab === item.id ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'} />
                <span className={`text-[11px] font-bold ${activeTab === item.id ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`}>{item.label}</span>
             </button>
           ))}
           {/* Mobile Dark Mode Toggle within nav */}
           <button onClick={() => setDarkMode(!darkMode)} className="relative flex flex-col items-center gap-1 p-2 w-20 text-slate-500 dark:text-slate-400">
             {darkMode ? <Sun size={26} /> : <Moon size={26} />}
             <span className="text-[11px] font-bold">Theme</span>
           </button>
        </div>
      </nav>
      
    </div>
  );
}
