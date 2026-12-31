import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  clampZoom,
  getTouchDistance,
} from '@/location/map-gestures';
import {
  buildGoogleMapsDirectionsUrl,
  fetchNearbyHospitals,
  formatHospitalDistance,
  getFriendlyHospitalErrorMessage,
  latLonToTileXY,
  type NearbyHospital,
} from '@/location/nearby-hospitals';
import { Radii, SOSColors, Spacing, Typography } from '@/theme';

const TILE_SIZE = 256;
const MIN_ZOOM = 11;
const MAX_ZOOM = 17;
const RADIUS_OPTIONS = [
  { label: '3 km', meters: 3000 },
  { label: '5 km', meters: 5000 },
  { label: '10 km', meters: 10000 },
] as const;

export default function NearbyHospitalsScreen() {
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();
  const compactMapHeight = Math.round(
    Math.max(185, Math.min(245, windowHeight * 0.3))
  );

  const [userLocation, setUserLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [mapCenter, setMapCenter] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [zoom, setZoom] = useState<number>(14);
  const [mapSize, setMapSize] = useState<{ width: number; height: number }>({
    width: 360,
    height: compactMapHeight,
  });
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });

  const [radiusMeters, setRadiusMeters] = useState<number>(5000);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [hospitals, setHospitals] = useState<NearbyHospital[]>([]);
  const [selectedHospital, setSelectedHospital] =
    useState<NearbyHospital | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);

  const requestIdRef = useRef<number>(0);

  const [panResponder] = useState(() => {
    let lastDx = 0;
    let lastDy = 0;
    let isPinching = false;
    let lastPinchDist = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: (evt) =>
        evt.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (evt, gesture) =>
        evt.nativeEvent.touches.length >= 2 ||
        Math.abs(gesture.dx) > 5 ||
        Math.abs(gesture.dy) > 5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt, gesture) => {
        const touches = evt.nativeEvent.touches;
        lastDx = gesture.dx;
        lastDy = gesture.dy;
        if (touches.length >= 2) {
          isPinching = true;
          lastPinchDist = getTouchDistance(touches[0], touches[1]);
        } else {
          isPinching = false;
          lastPinchDist = 0;
        }
      },
      onPanResponderMove: (evt, gesture) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dist = getTouchDistance(touches[0], touches[1]);
          if (!isPinching) {
            isPinching = true;
            lastPinchDist = dist;
            return;
          }
          if (lastPinchDist > 0 && dist > 0) {
            const deltaZoom = Math.log2(dist / lastPinchDist);
            lastPinchDist = dist;
            if (Math.abs(deltaZoom) > 0.002) {
              setZoom((prev) => clampZoom(prev + deltaZoom, MIN_ZOOM, MAX_ZOOM));
            }
          }
          return;
        }

        // Transitioning from 2 fingers back to 1 finger: reset pan baseline so map does not jump
        if (isPinching) {
          isPinching = false;
          lastPinchDist = 0;
          lastDx = gesture.dx;
          lastDy = gesture.dy;
          return;
        }

        const ddx = gesture.dx - lastDx;
        const ddy = gesture.dy - lastDy;
        lastDx = gesture.dx;
        lastDy = gesture.dy;
        setPanOffset((prev) => ({
          x: Math.max(-280, Math.min(280, prev.x + ddx)),
          y: Math.max(-220, Math.min(220, prev.y + ddy)),
        }));
      },
      onPanResponderRelease: () => {
        isPinching = false;
        lastPinchDist = 0;
      },
      onPanResponderTerminate: () => {
        isPinching = false;
        lastPinchDist = 0;
      },
    });
  });

  const loadHospitals = useCallback(async (targetRadius: number) => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setErrorMessage(null);
    setPermissionDenied(false);

    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (reqId !== requestIdRef.current) return;

      if (perm.status !== 'granted') {
        setPermissionDenied(true);
        setErrorMessage(
          'Location permission is required to find nearby hospitals. Enable Location in Settings, then tap Try Again.'
        );
        return;
      }

      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (reqId !== requestIdRef.current) return;

      if (!servicesEnabled) {
        setErrorMessage(
          'GPS location is turned off on your phone. Please turn on Location services and tap Retry.'
        );
        return;
      }

      let pos = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
      ]);
      if (reqId !== requestIdRef.current) return;

      if (!pos) {
        pos = await Location.getLastKnownPositionAsync({ maxAge: 300000 });
      }
      if (reqId !== requestIdRef.current) return;

      if (!pos) {
        setErrorMessage(
          'Unable to detect your GPS location right now. Move near an open window and tap Retry.'
        );
        return;
      }

      const coords = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setUserLocation(coords);
      setMapCenter(coords);
      setPanOffset({ x: 0, y: 0 });

      const list = await fetchNearbyHospitals(
        coords.latitude,
        coords.longitude,
        targetRadius
      );
      if (reqId !== requestIdRef.current) return;

      setHospitals(list);
      setSelectedHospital(list[0] ?? null);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setErrorMessage(getFriendlyHospitalErrorMessage(err));
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (!cancelled) {
        void loadHospitals(radiusMeters);
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [loadHospitals, radiusMeters]);

  const filteredHospitals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return hospitals;
    return hospitals.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        h.address.toLowerCase().includes(q) ||
        (h.hospitalType?.toLowerCase().includes(q) ?? false)
    );
  }, [hospitals, searchQuery]);

  const handleRecenter = () => {
    if (!userLocation) return;
    setMapCenter(userLocation);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleViewOnMap = (hospital: NearbyHospital) => {
    setSelectedHospital(hospital);
    setMapCenter({
      latitude: hospital.latitude,
      longitude: hospital.longitude,
    });
    setPanOffset({ x: 0, y: 0 });
    setZoom((z) => (z < 15 ? 15 : z));
  };

  const handleDirections = async (hospital: NearbyHospital) => {
    const url = buildGoogleMapsDirectionsUrl(
      hospital.latitude,
      hospital.longitude
    );
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert(
          'Navigation Unavailable',
          'No maps or browser app is available to open directions.'
        );
        return;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Navigation Error',
        'Unable to launch Google Maps directions.'
      );
    }
  };

  const mapProjection = useMemo(() => {
    const center = mapCenter ?? userLocation;
    if (!center) return null;

    const tileZoom = Math.round(clampZoom(zoom, MIN_ZOOM, MAX_ZOOM));
    const pixelSize = TILE_SIZE * Math.pow(2, zoom - tileZoom);

    const centerTile = latLonToTileXY(center.latitude, center.longitude, tileZoom);
    const centerPxX = centerTile.x * pixelSize;
    const centerPxY = centerTile.y * pixelSize;

    const viewCenterX = mapSize.width / 2 + panOffset.x;
    const viewCenterY = mapSize.height / 2 + panOffset.y;

    const baseTileX = Math.floor(centerTile.x);
    const baseTileY = Math.floor(centerTile.y);
    const maxTileIndex = Math.pow(2, tileZoom) - 1;

    const tiles: {
      key: string;
      url: string;
      left: number;
      top: number;
      size: number;
    }[] = [];

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const tx = baseTileX + dx;
        const ty = baseTileY + dy;
        if (ty < 0 || ty > maxTileIndex) continue;
        const wrappedX =
          ((tx % (maxTileIndex + 1)) + (maxTileIndex + 1)) % (maxTileIndex + 1);
        const left = viewCenterX + (tx * pixelSize - centerPxX);
        const top = viewCenterY + (ty * pixelSize - centerPxY);
        if (
          left + pixelSize < 0 ||
          left > mapSize.width ||
          top + pixelSize < 0 ||
          top > mapSize.height
        ) {
          continue;
        }
        tiles.push({
          key: `${tileZoom}-${wrappedX}-${ty}`,
          url: `https://tile.openstreetmap.org/${tileZoom}/${wrappedX}/${ty}.png`,
          left,
          top,
          size: pixelSize + 0.5,
        });
      }
    }

    const projectPoint = (lat: number, lon: number) => {
      const t = latLonToTileXY(lat, lon, tileZoom);
      return {
        x: viewCenterX + (t.x * pixelSize - centerPxX),
        y: viewCenterY + (t.y * pixelSize - centerPxY),
      };
    };

    const userPoint = userLocation
      ? projectPoint(userLocation.latitude, userLocation.longitude)
      : null;

    const hospitalPoints = filteredHospitals.map((h) => ({
      hospital: h,
      ...projectPoint(h.latitude, h.longitude),
    }));

    return { tiles, userPoint, hospitalPoints };
  }, [mapCenter, userLocation, zoom, mapSize, panOffset, filteredHospitals]);

  const renderSkeletonList = () => (
    <View style={styles.listContent}>
      {[1, 2, 3].map((idx) => (
        <View
          key={idx}
          style={[styles.skeletonCard, { backgroundColor: SOSColors.surface }]}>
          <View style={styles.skeletonTitleRow}>
            <View style={[styles.skeletonBar, { width: '62%', height: 16 }]} />
            <View style={[styles.skeletonBar, { width: 58, height: 22 }]} />
          </View>
          <View style={[styles.skeletonBar, { width: '84%', height: 12 }]} />
          <View style={[styles.skeletonBar, { width: '48%', height: 12 }]} />
          <View style={styles.skeletonActionsRow}>
            <View style={[styles.skeletonBar, { flex: 1, height: 38 }]} />
            <View style={[styles.skeletonBar, { flex: 1, height: 38 }]} />
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.container, { backgroundColor: SOSColors.background }]}>
      {/* Compact Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: SOSColors.surface }]}
          accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={20} color={SOSColors.text} />
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text style={[Typography.h3, { color: SOSColors.text }]}>
            Nearby Hospitals
          </Text>
          <Text
            style={[Typography.small, { color: SOSColors.textSecondary }]}
            numberOfLines={1}>
            {userLocation
              ? `Current GPS: ${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`
              : loading
                ? 'Acquiring GPS location...'
                : 'Location unavailable'}
          </Text>
        </View>

        <Pressable
          onPress={() => void loadHospitals(radiusMeters)}
          disabled={loading}
          style={[
            styles.refreshBtn,
            { backgroundColor: '#14B8A6', opacity: loading ? 0.75 : 1 },
          ]}
          accessibilityLabel="Refresh nearby hospitals">
          {loading ? (
            <ActivityIndicator size="small" color="#020B26" />
          ) : (
            <Ionicons name="refresh" size={16} color="#020B26" />
          )}
          <Text style={[Typography.small, { color: '#020B26', fontWeight: '800' }]}>
            Refresh
          </Text>
        </Pressable>
      </View>

      {/* Compact Responsive Map Section (~30% screen height) */}
      <View
        style={[
          styles.mapViewport,
          { height: compactMapHeight, backgroundColor: SOSColors.surface },
        ]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setMapSize({ width, height });
          }
        }}
        {...panResponder.panHandlers}>
        {mapProjection ? (
          <>
            {mapProjection.tiles.map((tile) => (
              <Image
                key={tile.key}
                source={{
                  uri: tile.url,
                  headers: {
                    'User-Agent': 'MamoriRxAI/1.3.15 (Android)',
                  },
                }}
                style={{
                  position: 'absolute',
                  left: tile.left,
                  top: tile.top,
                  width: tile.size,
                  height: tile.size,
                }}
                contentFit="cover"
              />
            ))}

            <View pointerEvents="none" style={styles.mapTintOverlay} />

            {mapProjection.userPoint && (
              <View
                pointerEvents="none"
                style={[
                  styles.userMarkerOuter,
                  {
                    left: mapProjection.userPoint.x - 13,
                    top: mapProjection.userPoint.y - 13,
                  },
                ]}>
                <View style={styles.userMarkerInner} />
              </View>
            )}

            {mapProjection.hospitalPoints.map(({ hospital, x, y }) => {
              const isSelected = selectedHospital?.id === hospital.id;
              return (
                <Pressable
                  key={hospital.id}
                  onPress={() => handleViewOnMap(hospital)}
                  accessibilityLabel={`Select ${hospital.name}`}
                  style={[
                    styles.hospitalPin,
                    {
                      left: x - 16,
                      top: y - 30,
                      backgroundColor: isSelected ? '#EF4444' : '#0D9488',
                      borderColor: isSelected ? '#FFFFFF' : '#CCFBF1',
                      transform: [{ scale: isSelected ? 1.18 : 1 }],
                    },
                  ]}>
                  <Ionicons name="medical" size={14} color="#FFFFFF" />
                </Pressable>
              );
            })}

            <View style={styles.mapControls}>
              <Pressable
                onPress={() =>
                  setZoom((z) => clampZoom(Math.round(z) + 1, MIN_ZOOM, MAX_ZOOM))
                }
                style={styles.mapControlBtn}
                accessibilityLabel="Zoom in">
                <Ionicons name="add" size={18} color={SOSColors.text} />
              </Pressable>
              <Pressable
                onPress={() =>
                  setZoom((z) => clampZoom(Math.round(z) - 1, MIN_ZOOM, MAX_ZOOM))
                }
                style={styles.mapControlBtn}
                accessibilityLabel="Zoom out">
                <Ionicons name="remove" size={18} color={SOSColors.text} />
              </Pressable>
              <Pressable
                onPress={handleRecenter}
                style={styles.mapControlBtn}
                accessibilityLabel="Recenter map">
                <Ionicons name="locate" size={17} color="#2DD4BF" />
              </Pressable>
            </View>

            <View pointerEvents="none" style={styles.attributionPill}>
              <Text style={styles.attributionText}>© OpenStreetMap</Text>
            </View>
          </>
        ) : (
          <View style={styles.mapPlaceholder}>
            {loading ? (
              <>
                <ActivityIndicator size="small" color="#2DD4BF" />
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Preparing map preview...
                </Text>
              </>
            ) : (
              <>
                <Ionicons
                  name="map-outline"
                  size={28}
                  color={SOSColors.textSecondary}
                />
                <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
                  Map waiting for GPS location
                </Text>
              </>
            )}
          </View>
        )}
      </View>

      {/* Search & Radius Bar */}
      <View style={styles.controlsBar}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: SOSColors.surface,
              borderColor: SOSColors.border,
            },
          ]}>
          <Ionicons name="search" size={17} color={SOSColors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search hospital name or area..."
            placeholderTextColor={SOSColors.textSecondary}
            style={[styles.searchInput, { color: SOSColors.text }]}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => setSearchQuery('')}
              hitSlop={8}
              accessibilityLabel="Clear search">
              <Ionicons
                name="close-circle"
                size={18}
                color={SOSColors.textSecondary}
              />
            </Pressable>
          )}
        </View>

        <View style={styles.radiusRow}>
          <Text style={[Typography.small, { color: SOSColors.textSecondary }]}>
            Radius:
          </Text>
          {RADIUS_OPTIONS.map((opt) => {
            const active = radiusMeters === opt.meters;
            return (
              <Pressable
                key={opt.meters}
                onPress={() => setRadiusMeters(opt.meters)}
                style={[
                  styles.radiusChip,
                  {
                    backgroundColor: active
                      ? 'rgba(20, 184, 166, 0.2)'
                      : SOSColors.surface,
                    borderColor: active ? '#14B8A6' : SOSColors.border,
                  },
                ]}>
                <Text
                  style={[
                    Typography.small,
                    {
                      color: active ? '#2DD4BF' : SOSColors.textSecondary,
                      fontWeight: active ? '800' : '600',
                    },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
          {!loading && hospitals.length > 0 && (
            <Text
              style={[
                Typography.small,
                { color: SOSColors.textSecondary, marginLeft: 'auto' },
              ]}>
              {filteredHospitals.length} found
            </Text>
          )}
        </View>
      </View>

      {/* Scrollable Hospital List & User-Friendly States */}
      {loading ? (
        renderSkeletonList()
      ) : errorMessage ? (
        <View style={styles.centerStateContainer}>
          <View
            style={[
              styles.stateCard,
              {
                backgroundColor: SOSColors.surface,
                borderColor: permissionDenied
                  ? SOSColors.warningAmber
                  : SOSColors.sosRedBright,
              },
            ]}>
            <Ionicons
              name={permissionDenied ? 'location-outline' : 'cloud-offline-outline'}
              size={32}
              color={permissionDenied ? SOSColors.warningAmber : SOSColors.sosRedBright}
            />
            <Text
              style={[
                Typography.h3,
                { color: SOSColors.text, textAlign: 'center' },
              ]}>
              {permissionDenied
                ? 'Location Access Needed'
                : 'Unable to Load Hospitals'}
            </Text>
            <Text
              style={[
                Typography.caption,
                { color: SOSColors.textSecondary, textAlign: 'center' },
              ]}>
              {errorMessage}
            </Text>
            <View style={styles.stateBtnRow}>
              {permissionDenied && (
                <Pressable
                  onPress={() => void Linking.openSettings()}
                  style={[styles.stateActionBtn, { backgroundColor: '#14B8A6' }]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: '#020B26', fontWeight: '800' },
                    ]}>
                    Open Settings
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => void loadHospitals(radiusMeters)}
                style={[
                  styles.stateActionBtn,
                  {
                    backgroundColor: permissionDenied
                      ? SOSColors.surfaceElevated
                      : '#14B8A6',
                  },
                ]}>
                <Text
                  style={[
                    Typography.bodyMedium,
                    {
                      color: permissionDenied ? SOSColors.text : '#020B26',
                      fontWeight: '800',
                    },
                  ]}>
                  {permissionDenied ? 'Try Again' : 'Retry'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : (
        <FlatList
          data={filteredHospitals}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View
              style={[
                styles.stateCard,
                {
                  backgroundColor: SOSColors.surface,
                  borderColor: SOSColors.border,
                },
              ]}>
              <Ionicons
                name="medkit-outline"
                size={32}
                color={SOSColors.textSecondary}
              />
              <Text
                style={[
                  Typography.h3,
                  { color: SOSColors.text, textAlign: 'center' },
                ]}>
                No nearby hospitals found
              </Text>
              <Text
                style={[
                  Typography.caption,
                  { color: SOSColors.textSecondary, textAlign: 'center' },
                ]}>
                {searchQuery.trim()
                  ? 'No hospitals match your search. Clear the filter or expand the radius.'
                  : 'No nearby hospitals found. Try expanding the search.'}
              </Text>
              {radiusMeters < 10000 && (
                <Pressable
                  onPress={() => setRadiusMeters(10000)}
                  style={[styles.stateActionBtn, { backgroundColor: '#14B8A6' }]}>
                  <Text
                    style={[
                      Typography.bodyMedium,
                      { color: '#020B26', fontWeight: '800' },
                    ]}>
                    Expand to 10 km
                  </Text>
                </Pressable>
              )}
            </View>
          }
          renderItem={({ item }) => {
            const isSelected = selectedHospital?.id === item.id;
            return (
              <View
                style={[
                  styles.hospitalCard,
                  {
                    backgroundColor: SOSColors.surface,
                    borderColor: isSelected ? '#14B8A6' : SOSColors.border,
                  },
                ]}>
                <View style={styles.cardTopRow}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[Typography.h3, { color: SOSColors.text }]}>
                      {item.name}
                    </Text>
                    {item.hospitalType && (
                      <View style={styles.typePill}>
                        <Text style={styles.typePillText}>
                          {item.hospitalType}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.distanceBadge}>
                    <Ionicons name="walk-outline" size={13} color="#2DD4BF" />
                    <Text style={styles.distanceText}>
                      {formatHospitalDistance(item.distanceMeters)}
                    </Text>
                  </View>
                </View>

                {item.address ? (
                  <View style={styles.metaRow}>
                    <Ionicons
                      name="location-outline"
                      size={15}
                      color={SOSColors.textSecondary}
                    />
                    <Text
                      style={[
                        Typography.caption,
                        { color: SOSColors.textSecondary, flex: 1 },
                      ]}>
                      {item.address}
                    </Text>
                  </View>
                ) : null}

                {item.phone ? (
                  <View style={styles.metaRow}>
                    <Ionicons
                      name="call-outline"
                      size={15}
                      color={SOSColors.textSecondary}
                    />
                    <Text
                      style={[
                        Typography.caption,
                        { color: SOSColors.textSecondary, flex: 1 },
                      ]}>
                      {item.phone}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.cardActionsRow}>
                  <Pressable
                    onPress={() => handleViewOnMap(item)}
                    style={[
                      styles.viewMapBtn,
                      {
                        backgroundColor: isSelected
                          ? 'rgba(20, 184, 166, 0.16)'
                          : SOSColors.surfaceElevated,
                        borderColor: isSelected ? '#14B8A6' : SOSColors.border,
                      },
                    ]}>
                    <Ionicons
                      name="map-outline"
                      size={16}
                      color={isSelected ? '#2DD4BF' : SOSColors.text}
                    />
                    <Text
                      style={[
                        Typography.bodyMedium,
                        {
                          color: isSelected ? '#2DD4BF' : SOSColors.text,
                          fontWeight: '700',
                        },
                      ]}>
                      View on Map
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handleDirections(item)}
                    style={styles.directionsBtn}>
                    <Ionicons name="navigate" size={16} color="#020B26" />
                    <Text
                      style={[
                        Typography.bodyMedium,
                        { color: '#020B26', fontWeight: '800' },
                      ]}>
                      Directions
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: SOSColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
  },
  mapViewport: {
    marginHorizontal: Spacing.base,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: SOSColors.border,
    overflow: 'hidden',
    position: 'relative',
  },
  mapTintOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(2, 11, 38, 0.14)',
  },
  mapPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  userMarkerOuter: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(45, 212, 191, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userMarkerInner: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: '#2DD4BF',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  hospitalPin: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  mapControls: {
    position: 'absolute',
    right: 8,
    top: 8,
    gap: 6,
  },
  mapControlBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(7, 13, 31, 0.88)',
    borderWidth: 1,
    borderColor: SOSColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attributionPill: {
    position: 'absolute',
    left: 8,
    bottom: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(7, 13, 31, 0.78)',
  },
  attributionText: {
    color: SOSColors.textSecondary,
    fontSize: 10,
  },
  controlsBar: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
    gap: Spacing.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  radiusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  radiusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  hospitalCard: {
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  typePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(20, 184, 166, 0.14)',
  },
  typePillText: {
    color: '#2DD4BF',
    fontSize: 11,
    fontWeight: '700',
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(20, 184, 166, 0.16)',
  },
  distanceText: {
    color: '#2DD4BF',
    fontSize: 12,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  cardActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: 4,
  },
  viewMapBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  directionsBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.md,
    backgroundColor: '#14B8A6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  centerStateContainer: {
    flex: 1,
    padding: Spacing.base,
    justifyContent: 'center',
  },
  stateCard: {
    padding: Spacing.lg,
    borderRadius: Radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stateBtnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 4,
  },
  stateActionBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeletonCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: SOSColors.border,
    padding: Spacing.base,
    gap: 10,
  },
  skeletonTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  skeletonBar: {
    borderRadius: Radii.sm,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  skeletonActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 4,
  },
});
