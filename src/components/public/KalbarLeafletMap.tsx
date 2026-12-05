import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crosshair,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
} from 'lucide-react';
import { KALIMANTAN_BARAT_GEOJSON } from '../../data/kalbarGeoJson';
import { getSystemVisualMeta } from '../../data/powerPlantNetwork';
import {
  buildGoogleMapsDirectionsUrl,
  formatGpsCoords,
  formatKw,
} from '../../lib/powerPlantMetrics';
import { PowerPlantNode } from '../../types';
import { cn } from '../../lib/utils';

export type BasemapMode = 'korporat' | 'osm' | 'grid';

export interface KalbarMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitAll: () => void;
  flyToPlant: (plant: PowerPlantNode, zoom?: number) => void;
}

interface KalbarLeafletMapProps {
  plants: PowerPlantNode[];
  selectedPlant: PowerPlantNode | null;
  onSelectPlant: (plant: PowerPlantNode | null) => void;
  hoveredSystem: string | null;
  onHoverSystem: (system: string | null) => void;
  isDarkTheme?: boolean;
  onMapError?: (reason: string) => void;
}

const KALBAR_BOUNDS = L.latLngBounds([-3.08, 108.7], [2.05, 114.25]);

const escapeHtml = (str: string): string =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const computeDisplayCoords = (
  plants: PowerPlantNode[],
  zoom: number
): Map<string, { lat: number; lng: number; shifted: boolean }> => {
  const result = new Map<string, { lat: number; lng: number; shifted: boolean }>();
  if (zoom >= 12) {
    plants.forEach((p) => {
      result.set(p.plantId || p.id || p.namaPembangkit, {
        lat: p.latitude,
        lng: p.longitude,
        shifted: false,
      });
    });
    return result;
  }

  // Group co-located plants (< ~0.04 deg) so every plant is clearly clickable at overview zoom
  const assigned = new Set<number>();
  const spreadRadius = zoom < 8 ? 0.14 : zoom < 10 ? 0.07 : 0.025;

  plants.forEach((p, idx) => {
    if (assigned.has(idx)) return;
    const clusterIndices = [idx];
    for (let j = idx + 1; j < plants.length; j += 1) {
      if (assigned.has(j)) continue;
      const dLat = Math.abs(p.latitude - plants[j].latitude);
      const dLng = Math.abs(p.longitude - plants[j].longitude);
      if (dLat < 0.045 && dLng < 0.045) {
        clusterIndices.push(j);
      }
    }

    clusterIndices.forEach((cIdx) => assigned.add(cIdx));

    if (clusterIndices.length === 1) {
      result.set(p.plantId || p.id || p.namaPembangkit, {
        lat: p.latitude,
        lng: p.longitude,
        shifted: false,
      });
      return;
    }

    const count = clusterIndices.length;
    clusterIndices.forEach((cIdx, pos) => {
      const target = plants[cIdx];
      const angle = (2 * Math.PI * pos) / count - Math.PI / 4;
      result.set(target.plantId || target.id || target.namaPembangkit, {
        lat: target.latitude + Math.sin(angle) * spreadRadius * 0.72,
        lng: target.longitude + Math.cos(angle) * spreadRadius,
        shifted: true,
      });
    });
  });

  return result;
};

const createPlantMarkerIcon = (
  plant: PowerPlantNode,
  isSelected: boolean,
  isDimmed: boolean,
  delayMs: number
) => {
  const isPltg = plant.jenisPembangkit.toUpperCase().includes('PLTG');
  const sysMeta = getSystemVisualMeta(plant.sistemKelistrikan);
  const bg = isPltg ? '#173B65' : '#0072BC';
  const ringColor = isPltg ? '#F9D423' : sysMeta.strokeColor;
  const badgeColor = isPltg ? '#F9D423' : '#72C8F1';
  const iconGlyph = isPltg
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F9D423" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>`
    : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;

  const shortTag = escapeHtml(plant.jenisPembangkit);
  const shortName = escapeHtml(
    plant.namaPembangkit.replace(/^PLT[DG]+\s+/i, '')
  );

  const html = `
    <div
      class="simap-marker-wrapper ${isSelected ? 'is-selected' : ''}"
      style="position:relative;display:flex;flex-direction:column;align-items:center;opacity:${
        isDimmed ? '0.45' : '1'
      };animation:fadeIn 0.35s ease ${delayMs}ms both;"
    >
      <div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
        <span
          class="simap-marker-ring"
          style="position:absolute;inset:0;border-radius:9999px;border:2px solid ${
            isSelected ? '#F9D423' : ringColor
          };background:${isSelected ? 'rgba(249,212,35,0.22)' : 'transparent'};"
        ></span>
        <div
          style="
            position:relative;
            width:32px;
            height:32px;
            border-radius:${isPltg ? '10px' : '9999px'};
            background:${bg};
            border:2.5px solid ${isSelected ? '#F9D423' : '#FFFFFF'};
            box-shadow:0 6px 16px rgba(15,23,42,0.34);
            display:flex;
            align-items:center;
            justify-content:center;
          "
        >
          ${iconGlyph}
          <span
            style="
              position:absolute;
              top:-4px;
              right:-5px;
              padding:1px 4px;
              border-radius:4px;
              background:${badgeColor};
              color:#0F172A;
              font-size:8px;
              font-weight:800;
              line-height:1.1;
              letter-spacing:0.03em;
              box-shadow:0 1px 3px rgba(0,0,0,0.25);
            "
          >${shortTag}</span>
        </div>
      </div>
      <div
        style="
          margin-top:2px;
          padding:1px 6px;
          border-radius:6px;
          background:rgba(15,23,42,0.86);
          color:#F8FAFC;
          font-size:10px;
          font-weight:700;
          white-space:nowrap;
          border:1px solid ${isSelected ? '#F9D423' : 'rgba(114,200,241,0.35)'};
          box-shadow:0 2px 6px rgba(0,0,0,0.25);
        "
      >${shortName}</div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'simap-leaflet-div-icon',
    iconSize: [86, 54],
    iconAnchor: [43, 18],
    popupAnchor: [0, -20],
  });
};

const KalbarLeafletMap = forwardRef<KalbarMapHandle, KalbarLeafletMapProps>(
  (
    {
      plants,
      selectedPlant,
      onSelectPlant,
      hoveredSystem,
      onHoverSystem,
      isDarkTheme = false,
      onMapError,
    },
    ref
  ) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const tileLayerRef = useRef<L.TileLayer | null>(null);
    const geoLayerRef = useRef<L.GeoJSON | null>(null);
    const networkLayerRef = useRef<L.LayerGroup | null>(null);
    const markersLayerRef = useRef<L.LayerGroup | null>(null);
    const labelsLayerRef = useRef<L.LayerGroup | null>(null);

    const [basemap, setBasemap] = useState<BasemapMode>('korporat');
    const [zoomLevel, setZoomLevel] = useState<number>(7);
    const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
    const [tileFallbackNotice, setTileFallbackNotice] = useState<boolean>(false);

    const visiblePlants = useMemo(
      () =>
        plants.filter(
          (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
        ),
      [plants]
    );

    const fitBoundsToPlants = (mapInstance: L.Map, targetPlants: PowerPlantNode[]) => {
      if (targetPlants.length === 0) {
        mapInstance.fitBounds(KALBAR_BOUNDS, { padding: [26, 26], animate: true });
        return;
      }
      if (targetPlants.length === 1) {
        mapInstance.flyTo([targetPlants[0].latitude, targetPlants[0].longitude], 11, {
          duration: 0.75,
        });
        return;
      }
      const bounds = L.latLngBounds(
        targetPlants.map((p) => [p.latitude, p.longitude] as [number, number])
      );
      mapInstance.fitBounds(bounds.pad(0.24), {
        maxZoom: 11,
        animate: true,
        duration: 0.75,
      });
    };

    useImperativeHandle(ref, () => ({
      zoomIn: () => mapRef.current?.zoomIn(),
      zoomOut: () => mapRef.current?.zoomOut(),
      fitAll: () => {
        if (mapRef.current) fitBoundsToPlants(mapRef.current, visiblePlants);
      },
      flyToPlant: (plant, zoom = 14) => {
        if (mapRef.current) {
          mapRef.current.flyTo([plant.latitude, plant.longitude], zoom, {
            duration: 0.85,
          });
        }
      },
    }));

    // Initialize Leaflet map once
    useEffect(() => {
      if (!containerRef.current) return;
      try {
        const map = L.map(containerRef.current, {
          center: [0.05, 110.85],
          zoom: 7,
          minZoom: 6,
          maxZoom: 18,
          zoomControl: false,
          attributionControl: true,
        });

        map.fitBounds(KALBAR_BOUNDS, { padding: [24, 24] });

        const geoLayer = L.geoJSON(KALIMANTAN_BARAT_GEOJSON as any, {
          style: () => ({
            color: '#0072BC',
            weight: 2.2,
            opacity: 0.85,
            fillColor: '#0072BC',
            fillOpacity: 0.08,
            className: 'simap-kalbar-geojson',
          }),
        }).addTo(map);

        const networkLayer = L.layerGroup().addTo(map);
        const labelsLayer = L.layerGroup().addTo(map);
        const markersLayer = L.layerGroup().addTo(map);

        map.on('zoomend', () => {
          setZoomLevel(map.getZoom());
        });

        mapRef.current = map;
        geoLayerRef.current = geoLayer;
        networkLayerRef.current = networkLayer;
        labelsLayerRef.current = labelsLayer;
        markersLayerRef.current = markersLayer;

        const ro = new ResizeObserver(() => {
          map.invalidateSize();
        });
        ro.observe(containerRef.current);

        return () => {
          ro.disconnect();
          map.remove();
          mapRef.current = null;
        };
      } catch (err) {
        onMapError?.(
          err instanceof Error
            ? err.message
            : 'Inisialisasi peta interaktif gagal.'
        );
      }
    }, [onMapError]);

    // Sync GeoJSON border styling with dark/light theme & grid mode
    useEffect(() => {
      if (!geoLayerRef.current) return;
      geoLayerRef.current.setStyle({
        color: isDarkTheme || basemap === 'grid' ? '#72C8F1' : '#0072BC',
        weight: basemap === 'grid' ? 2.5 : 2,
        opacity: basemap === 'grid' ? 0.92 : 0.78,
        fillColor: isDarkTheme ? '#0EA5E9' : '#0072BC',
        fillOpacity: basemap === 'grid' ? 0.14 : 0.07,
      });
    }, [isDarkTheme, basemap]);

    // Manage Base Tile Layer with automatic fallback
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
        tileLayerRef.current = null;
      }

      if (basemap === 'grid') {
        setTileFallbackNotice(false);
        return;
      }

      const url =
        basemap === 'osm'
          ? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
          : isDarkTheme
          ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
          : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

      const attribution =
        basemap === 'osm'
          ? '&copy; OpenStreetMap contributors'
          : '&copy; OpenStreetMap &copy; CARTO';

      let errorCount = 0;
      const layer = L.tileLayer(url, {
        attribution,
        maxZoom: 18,
      });

      layer.on('tileerror', () => {
        errorCount += 1;
        if (errorCount >= 6) {
          setTileFallbackNotice(true);
          setBasemap('grid');
        }
      });

      layer.addTo(map);
      tileLayerRef.current = layer;

      return () => {
        if (tileLayerRef.current && mapRef.current) {
          mapRef.current.removeLayer(tileLayerRef.current);
          tileLayerRef.current = null;
        }
      };
    }, [basemap, isDarkTheme]);

    // Draw visual system grouping network lines + system labels + plant markers
    useEffect(() => {
      const map = mapRef.current;
      const networkLayer = networkLayerRef.current;
      const labelsLayer = labelsLayerRef.current;
      const markersLayer = markersLayerRef.current;
      if (!map || !networkLayer || !labelsLayer || !markersLayer) return;

      networkLayer.clearLayers();
      labelsLayer.clearLayers();
      markersLayer.clearLayers();

      const coordsMap = computeDisplayCoords(visiblePlants, zoomLevel);
      const activeSystemFilter =
        hoveredSystem || selectedPlant?.sistemKelistrikan || null;

      // Group visible plants by system to draw visual system grouping lines
      const bySystem = new Map<string, PowerPlantNode[]>();
      visiblePlants.forEach((p) => {
        const list = bySystem.get(p.sistemKelistrikan) || [];
        list.push(p);
        bySystem.set(p.sistemKelistrikan, list);
      });

      let sysIndex = 0;
      bySystem.forEach((sysPlants, sysName) => {
        const meta = getSystemVisualMeta(sysName);
        const isHighlighted = !activeSystemFilter || activeSystemFilter === sysName;
        const opacity = isHighlighted ? 0.88 : 0.2;
        const weight =
          activeSystemFilter === sysName ? 3.8 : sysPlants.length > 1 ? 2.6 : 2;

        // Visual grouping polyline (ordered west-to-east by longitude)
        const sorted = [...sysPlants].sort((a, b) => a.longitude - b.longitude);
        if (sorted.length >= 2) {
          const latlngs = sorted.map((p) => {
            const c = coordsMap.get(p.plantId || p.id || p.namaPembangkit);
            return [c ? c.lat : p.latitude, c ? c.lng : p.longitude] as [
              number,
              number
            ];
          });

          // Underlying soft glow stroke
          L.polyline(latlngs, {
            color: meta.strokeColor,
            weight: weight + 4,
            opacity: isHighlighted ? 0.16 : 0.04,
            interactive: false,
          }).addTo(networkLayer);

          // Animated dashed visual system grouping line
          L.polyline(latlngs, {
            color: meta.strokeColor,
            weight,
            opacity,
            className: 'simap-network-line',
            interactive: false,
          }).addTo(networkLayer);
        } else if (sorted.length === 1) {
          // Single-plant system regional aura circle (visual grouping)
          L.circle([sorted[0].latitude, sorted[0].longitude], {
            radius: 26000,
            color: meta.strokeColor,
            weight: activeSystemFilter === sysName ? 2.5 : 1.5,
            opacity: isHighlighted ? 0.72 : 0.18,
            fillColor: meta.strokeColor,
            fillOpacity: isHighlighted ? 0.09 : 0.02,
            className: 'simap-network-line',
            interactive: false,
          }).addTo(networkLayer);
        }

        // Animated system label badge at overview zoom
        if (zoomLevel <= 10) {
          const avgLat =
            sorted.reduce((s, p) => s + p.latitude, 0) / sorted.length;
          const avgLng =
            sorted.reduce((s, p) => s + p.longitude, 0) / sorted.length;
          const anchor: [number, number] =
            meta.labelAnchor || [avgLat + 0.25, avgLng];

          const delay = sysIndex * 180;
          const labelIcon = L.divIcon({
            html: `
              <div style="
                pointer-events:none;
                display:inline-flex;
                align-items:center;
                gap:5px;
                padding:3px 9px;
                border-radius:9999px;
                background:${
                  isDarkTheme
                    ? 'rgba(14, 26, 46, 0.9)'
                    : 'rgba(255, 255, 255, 0.92)'
                };
                border:1.5px solid ${meta.strokeColor};
                color:${isDarkTheme ? '#F8FAFC' : '#173B65'};
                font-size:9.5px;
                font-weight:800;
                letter-spacing:0.08em;
                white-space:nowrap;
                box-shadow:0 4px 12px rgba(15,23,42,0.16);
                opacity:${isHighlighted ? '1' : '0.35'};
                transition:opacity 0.2s ease;
                animation:fadeIn 0.45s ease ${delay}ms both;
              ">
                <span style="width:7px;height:7px;border-radius:9999px;background:${
                  meta.strokeColor
                };display:inline-block;"></span>
                ${escapeHtml(meta.label)}
              </div>
            `,
            className: 'simap-system-label',
            iconSize: [150, 24],
            iconAnchor: [75, 12],
          });
          L.marker(anchor, { icon: labelIcon, interactive: false }).addTo(
            labelsLayer
          );
        }
        sysIndex += 1;
      });

      // Plot markers
      visiblePlants.forEach((plant, idx) => {
        const key = plant.plantId || plant.id || plant.namaPembangkit;
        const coord = coordsMap.get(key) || {
          lat: plant.latitude,
          lng: plant.longitude,
          shifted: false,
        };
        const isSelected =
          Boolean(selectedPlant) &&
          (selectedPlant?.plantId || selectedPlant?.id) ===
            (plant.plantId || plant.id);
        const isDimmed =
          Boolean(hoveredSystem) && plant.sistemKelistrikan !== hoveredSystem;

        if (coord.shifted) {
          // Subtle tether line back to exact true GPS coordinate when fanned at overview zoom
          L.polyline(
            [
              [plant.latitude, plant.longitude],
              [coord.lat, coord.lng],
            ],
            {
              color: '#94A3B8',
              weight: 1.3,
              dashArray: '3 3',
              opacity: 0.75,
              interactive: false,
            }
          ).addTo(networkLayer);

          L.circleMarker([plant.latitude, plant.longitude], {
            radius: 3,
            color: '#0072BC',
            fillColor: '#F9D423',
            fillOpacity: 1,
            weight: 1.2,
            interactive: false,
          }).addTo(networkLayer);
        }

        const marker = L.marker([coord.lat, coord.lng], {
          icon: createPlantMarkerIcon(plant, isSelected, isDimmed, idx * 65),
          zIndexOffset: isSelected ? 900 : 100 + idx,
        });

        const tooltipHtml = `
          <div style="padding:10px 12px;min-width:190px;font-family:'Plus Jakarta Sans',sans-serif;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <span style="font-size:10px;font-weight:800;color:#72C8F1;text-transform:uppercase;letter-spacing:0.06em;">
                ${escapeHtml(plant.sistemKelistrikan)}
              </span>
              <span style="font-size:9px;font-weight:800;padding:1px 5px;border-radius:4px;background:${
                plant.jenisPembangkit === 'PLTG' ? '#F9D423' : '#0072BC'
              };color:${
                plant.jenisPembangkit === 'PLTG' ? '#173B65' : '#FFFFFF'
              };">
                ${escapeHtml(plant.jenisPembangkit)}
              </span>
            </div>
            <div style="font-size:13px;font-weight:800;color:#FFFFFF;margin-bottom:6px;">
              ${escapeHtml(plant.namaPembangkit)}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;border-top:1px solid rgba(148,163,184,0.22);padding-top:6px;">
              <div>
                <div style="font-size:9px;color:#94A3B8;text-transform:uppercase;font-weight:700;">DMN</div>
                <div style="font-size:11.5px;font-weight:800;color:#F8FAFC;font-variant-numeric:tabular-nums;">${escapeHtml(
                  formatKw(plant.dmnKw)
                )}</div>
              </div>
              <div>
                <div style="font-size:9px;color:#94A3B8;text-transform:uppercase;font-weight:700;">Beban Puncak</div>
                <div style="font-size:11.5px;font-weight:800;color:#F9D423;font-variant-numeric:tabular-nums;">${escapeHtml(
                  formatKw(plant.bebanPuncakKw)
                )}</div>
              </div>
            </div>
          </div>
        `;

        marker.bindTooltip(tooltipHtml, {
          direction: 'top',
          offset: [0, -18],
          opacity: 1,
          className: 'simap-leaflet-tooltip',
        });

        const mapsDirUrl = buildGoogleMapsDirectionsUrl(
          plant.latitude,
          plant.longitude
        );
        const popupHtml = `
          <div style="padding:14px;font-family:'Plus Jakarta Sans',sans-serif;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
              <span style="font-size:10px;font-weight:800;color:#0072BC;text-transform:uppercase;letter-spacing:0.06em;">
                ${escapeHtml(plant.sistemKelistrikan)}
              </span>
              <span style="font-size:10px;font-weight:800;color:#173B65;background:#F9D423;padding:1px 6px;border-radius:4px;">
                ${escapeHtml(plant.jenisPembangkit)}
              </span>
            </div>
            <div style="font-size:14px;font-weight:800;margin-bottom:2px;">
              ${escapeHtml(plant.namaPembangkit)}
            </div>
            <div style="font-size:11px;opacity:0.75;margin-bottom:8px;">
              ${escapeHtml(plant.unitLayanan)}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px;border-radius:10px;background:rgba(0,114,188,0.08);margin-bottom:8px;">
              <div>
                <div style="font-size:9px;opacity:0.7;font-weight:700;">DMN</div>
                <div style="font-size:12px;font-weight:800;font-variant-numeric:tabular-nums;">${escapeHtml(
                  formatKw(plant.dmnKw)
                )}</div>
              </div>
              <div>
                <div style="font-size:9px;opacity:0.7;font-weight:700;">BEBAN PUNCAK</div>
                <div style="font-size:12px;font-weight:800;font-variant-numeric:tabular-nums;">${escapeHtml(
                  formatKw(plant.bebanPuncakKw)
                )}</div>
              </div>
            </div>
            <div style="font-size:10.5px;opacity:0.8;line-height:1.45;margin-bottom:8px;">
              ${escapeHtml(plant.alamat)}
            </div>
            <div style="font-size:10px;font-family:'JetBrains Mono',monospace;opacity:0.7;margin-bottom:10px;">
              GPS: ${escapeHtml(formatGpsCoords(plant.latitude, plant.longitude))}
            </div>
            <a href="${escapeHtml(
              mapsDirUrl
            )}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;width:100%;padding:7px 10px;border-radius:8px;background:#0072BC;color:#FFFFFF;font-size:11px;font-weight:700;text-decoration:none;">
              Buka Rute Google Maps &rarr;
            </a>
          </div>
        `;

        marker.bindPopup(popupHtml, {
          className: 'simap-leaflet-popup',
          maxWidth: 270,
        });

        marker.on('mouseover', () => {
          onHoverSystem(plant.sistemKelistrikan);
        });
        marker.on('mouseout', () => {
          onHoverSystem(null);
        });
        marker.on('click', () => {
          onSelectPlant(plant);
          map.flyTo([plant.latitude, plant.longitude], Math.max(map.getZoom(), 13), {
            duration: 0.75,
          });
        });

        marker.addTo(markersLayer);
      });
    }, [
      visiblePlants,
      zoomLevel,
      selectedPlant,
      hoveredSystem,
      isDarkTheme,
      onHoverSystem,
      onSelectPlant,
    ]);

    // Auto fit bounds when filtered plant list changes
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      if (!selectedPlant) {
        fitBoundsToPlants(map, visiblePlants);
      }
    }, [visiblePlants.length]);

    // Handle fullscreen changes safely
    useEffect(() => {
      const onFsChange = () => {
        setIsFullscreen(Boolean(document.fullscreenElement));
        setTimeout(() => mapRef.current?.invalidateSize(), 150);
      };
      document.addEventListener('fullscreenchange', onFsChange);
      return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    const toggleFullscreen = async () => {
      if (!wrapperRef.current) return;
      try {
        if (!document.fullscreenElement) {
          await wrapperRef.current.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        setIsFullscreen((v) => !v);
        setTimeout(() => mapRef.current?.invalidateSize(), 150);
      }
    };

    return (
      <div
        ref={wrapperRef}
        className={cn(
          'relative w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 shadow-inner transition-all',
          isFullscreen
            ? 'h-screen rounded-none bg-slate-950'
            : 'h-[430px] sm:h-[520px]',
          basemap === 'grid'
            ? 'bg-gradient-to-br from-[#EAF6FC] via-[#F4F8FB] to-white dark:from-[#071120] dark:via-[#0B192E] dark:to-[#0F2442]'
            : 'bg-slate-100 dark:bg-slate-950'
        )}
      >
        {/* Subtle Digital Energy Grid Overlay */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 z-[200]',
            basemap === 'grid' ? 'opacity-100' : 'opacity-25 dark:opacity-20'
          )}
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(0,114,188,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,114,188,0.12) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        {/* Leaflet Mount Node */}
        <div
          ref={containerRef}
          className="w-full h-full relative z-[100]"
          aria-label="Peta Interaktif Persebaran Pembangkit Kalimantan Barat"
        />

        {/* Top-Left Basemap Mode Switcher */}
        <div className="absolute top-3 left-3 z-[400] flex flex-wrap items-center gap-1.5 bg-white/95 dark:bg-[#0E1A2E]/95 backdrop-blur-md p-1 rounded-xl border border-slate-200/90 dark:border-slate-700/80 shadow-md">
          {[
            { id: 'korporat' as BasemapMode, label: 'Korporat', icon: Layers },
            { id: 'osm' as BasemapMode, label: 'OpenStreetMap', icon: Globe },
            { id: 'grid' as BasemapMode, label: 'Peta Grid Kalbar', icon: Crosshair },
          ].map((mode) => {
            const Icon = mode.icon;
            const active = basemap === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  setTileFallbackNotice(false);
                  setBasemap(mode.id);
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0',
                  active
                    ? 'bg-[#0072BC] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                )}
              >
                <Icon size={12} />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Top-Right Interactive Map Controls */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
          <div className="flex flex-col bg-white/95 dark:bg-[#0E1A2E]/95 backdrop-blur-md rounded-xl border border-slate-200/90 dark:border-slate-700/80 shadow-md overflow-hidden divide-y divide-slate-200/80 dark:divide-slate-700/80">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Perbesar peta"
              title="Perbesar (Zoom In)"
              className="p-2 text-slate-700 dark:text-slate-200 hover:bg-[#EAF6FC] dark:hover:bg-slate-800 hover:text-[#0072BC] transition-colors"
            >
              <Plus size={16} />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Perkecil peta"
              title="Perkecil (Zoom Out)"
              className="p-2 text-slate-700 dark:text-slate-200 hover:bg-[#EAF6FC] dark:hover:bg-slate-800 hover:text-[#0072BC] transition-colors"
            >
              <Minus size={16} />
            </button>
            <button
              type="button"
              onClick={() =>
                mapRef.current && fitBoundsToPlants(mapRef.current, visiblePlants)
              }
              aria-label="Fokus seluruh Kalimantan Barat"
              title="Tampilkan Semua Titik"
              className="p-2 text-slate-700 dark:text-slate-200 hover:bg-[#EAF6FC] dark:hover:bg-slate-800 hover:text-[#0072BC] transition-colors"
            >
              <Crosshair size={16} />
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}
              className="p-2 text-slate-700 dark:text-slate-200 hover:bg-[#EAF6FC] dark:hover:bg-slate-800 hover:text-[#0072BC] transition-colors"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        </div>

        {/* Bottom-Left Geographic Coordinate & Micro-Spread Helper */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex flex-wrap items-center gap-2 max-w-[calc(100%-6rem)]">
          <div className="px-3 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-[#72C8F1]/30 text-[10.5px] font-semibold text-slate-200 shadow-md">
            Batas Provinsi Kalimantan Barat ·{' '}
            <span className="font-mono text-[#72C8F1]">
              {visiblePlants.length} Pembangkit
            </span>
            {zoomLevel < 12 && (
              <span className="hidden sm:inline text-slate-400">
                {' '}
                · Klik marker untuk zoom presisi
              </span>
            )}
          </div>
          {tileFallbackNotice && (
            <div className="px-2.5 py-1 rounded-lg bg-amber-500/90 text-slate-950 text-[10px] font-bold">
              Mode Peta Grid Aktif (Tile eksternal tidak terjangkau)
            </div>
          )}
        </div>
      </div>
    );
  }
);

KalbarLeafletMap.displayName = 'KalbarLeafletMap';

export default KalbarLeafletMap;
