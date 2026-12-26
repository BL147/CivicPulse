/**
 * CivicPulse — Citizen App (citizen.js)
 * Install deps: expo install expo-camera expo-location react-native-maps
 *               expo install @react-native-async-storage/async-storage
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, ActivityIndicator,
  Animated, Easing, StatusBar, SafeAreaView, ScrollView,
  Platform, TextInput, Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import MapView, { Marker, Circle } from 'react-native-maps';

const API_BASE    = 'https://civicpulse-s6ax.onrender.com'; // ← your LAN IP
const SESSION_KEY = 'civicpulse_citizen';

const C = {
  bg:           '#F7F6F3',
  surface:      '#FFFFFF',
  surfaceAlt:   '#F1F0EC',
  border:       '#E2E0D8',
  borderStrong: '#CBC8BE',

  text:         '#1B1C1A',
  textMuted:    '#5B5D56',
  textSubtle:   '#6B6D66',

  accent:       '#1F4E79',
  accentSoft:   '#EAF0F6',
  accentBorder: '#B8CCE0',

  amber:        '#9A6000',
  amberSoft:    '#FDF5E6',
  amberBorder:  '#E8CFA0',

  orange:       '#B54708',
  orangeSoft:   '#FEF3EB',
  orangeBorder: '#F2CEB4',

  teal:         '#1B6B5F',
  tealSoft:     '#E6F2F0',
  tealBorder:   '#B0D4CE',

  green:        '#1E6B3A',
  greenSoft:    '#EBF5EE',
  greenBorder:  '#B5D9C2',

  red:          '#B42318',
  redSoft:      '#FDF0EE',
  redBorder:    '#EBBAB5',
};

const SEVERITY_META = [
  null,
  { color: C.green,  bg: C.greenSoft,  border: C.greenBorder,  label: 'Low' },
  { color: C.teal,   bg: C.tealSoft,   border: C.tealBorder,   label: 'Moderate' },
  { color: C.amber,  bg: C.amberSoft,  border: C.amberBorder,  label: 'Notable' },
  { color: C.orange, bg: C.orangeSoft, border: C.orangeBorder, label: 'High' },
  { color: C.red,    bg: C.redSoft,    border: C.redBorder,    label: 'Critical' },
];

// ─── BRAND MARK ───────────────────────────────────────────────────────────────
function BrandMark({ size = 28, light = false }) {
  const inner = Math.round(size * 0.36);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.25),
        backgroundColor: light ? 'rgba(255,255,255,0.2)' : C.accent,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: light ? 1 : 0,
        borderColor: 'rgba(255,255,255,0.45)',
      }}
    >
      <View
        style={{
          width: inner,
          height: inner,
          borderRadius: inner / 2,
          backgroundColor: '#FFFFFF',
        }}
      />
    </View>
  );
}

// ─── GPS LOCATION PREVIEW ────────────────────────────────────────────────────
function LocationPreview({ coords, onConfirm, onRetry, loading }) {
  const slideY = useRef(new Animated.Value(28)).current;
  const fade   = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideY, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fade,   { toValue: 1, duration: 260, useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.card, { opacity: fade, transform: [{ translateY: slideY }] }]}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.statusDotGreen} />
        <Text style={styles.cardHeaderTitle}>Confirm issue location</Text>
      </View>

      <MapView
        style={styles.miniMap}
        initialRegion={{
          latitude: coords.latitude,
          longitude: coords.longitude,
          latitudeDelta: 0.003,
          longitudeDelta: 0.003,
        }}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
        mapType="standard"
        userInterfaceStyle="light"
      >
        <Marker
          coordinate={{ latitude: coords.latitude, longitude: coords.longitude }}
          pinColor={C.red}
        />
        <Circle
          center={{ latitude: coords.latitude, longitude: coords.longitude }}
          radius={30}
          fillColor="rgba(180,35,24,0.12)"
          strokeColor={C.red}
          strokeWidth={1}
        />
      </MapView>

      <View style={styles.coordRow}>
        <View style={styles.coordItem}>
          <Text style={styles.coordLabel}>Latitude</Text>
          <Text style={styles.coordValue}>{coords.latitude.toFixed(6)}</Text>
        </View>
        <View style={styles.coordSep} />
        <View style={styles.coordItem}>
          <Text style={styles.coordLabel}>Longitude</Text>
          <Text style={styles.coordValue}>{coords.longitude.toFixed(6)}</Text>
        </View>
        <View style={styles.coordSep} />
        <View style={styles.coordItem}>
          <Text style={styles.coordLabel}>Accuracy</Text>
          <Text style={[styles.coordValue, { color: C.green }]}>
            ±{Math.round(coords.accuracy ?? 0)}m
          </Text>
        </View>
      </View>

      <View style={styles.lpActions}>
        <TouchableOpacity style={styles.secondaryBtn} onPress={onRetry} disabled={loading} activeOpacity={0.75}>
          <Text style={styles.secondaryBtnText}>Re-lock GPS</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryBtnFlex} onPress={onConfirm} disabled={loading} activeOpacity={0.85}>
          {loading
            ? <ActivityIndicator size="small" color="#FFFFFF" />
            : <Text style={styles.primaryBtnText}>Submit report</Text>
          }
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

// ─── RESULT CARD ─────────────────────────────────────────────────────────────
function ResultCard({ data, coords, gamification, onReset }) {
  const slideY = useRef(new Animated.Value(28)).current;
  const fade   = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideY, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fade,   { toValue: 1, duration: 280, useNativeDriver: true }),
    ]).start();
  }, []);

  const ticketId = useRef(`CP-${Math.floor(Math.random() * 90000 + 10000)}`).current;
  const sev = SEVERITY_META[data.severity] || {
    color: C.textMuted, bg: C.surfaceAlt, border: C.border, label: 'Unknown',
  };

  return (
    <Animated.View style={[styles.card, { opacity: fade, transform: [{ translateY: slideY }] }]}>
      {gamification && (
        <View style={styles.pointsBanner}>
          <Text style={styles.pointsBannerMain}>+{gamification.pointsEarned} points earned</Text>
          <Text style={styles.pointsBannerSub}>
            {gamification.streak > 1
              ? `${gamification.streak}-day reporting streak · ${gamification.totalPoints} total points`
              : `${gamification.totalPoints} total points`}
          </Text>
        </View>
      )}

      <View style={styles.rcHeader}>
        <View>
          <Text style={styles.rcLabel}>Report filed</Text>
          <Text style={styles.rcTicket}>{ticketId}</Text>
        </View>
        <View style={styles.filedBadge}>
          <View style={styles.statusDotGreen} />
          <Text style={styles.filedBadgeText}>Pending</Text>
        </View>
      </View>

      <View style={styles.rcBody}>
        <Text style={styles.rcCategory}>{data.category}</Text>
        <View style={[styles.badge, { backgroundColor: sev.bg, borderColor: sev.border }]}>
          <View style={[styles.badgeDot, { backgroundColor: sev.color }]} />
          <Text style={[styles.badgeText, { color: sev.color }]}>{sev.label} severity</Text>
        </View>

        <View style={styles.divider} />

        <Text style={styles.sectionLabel}>Assessment</Text>
        <Text style={styles.rcDescription}>{data.description}</Text>

        {coords && (
          <>
            <View style={styles.divider} />
            <Text style={styles.sectionLabel}>Pinned location</Text>
            <MapView
              style={styles.resultMap}
              initialRegion={{
                latitude: coords.latitude,
                longitude: coords.longitude,
                latitudeDelta: 0.004,
                longitudeDelta: 0.004,
              }}
              scrollEnabled={false}
              zoomEnabled={false}
              mapType="standard"
              userInterfaceStyle="light"
            >
              <Marker
                coordinate={{ latitude: coords.latitude, longitude: coords.longitude }}
                pinColor={C.red}
              />
              <Circle
                center={{ latitude: coords.latitude, longitude: coords.longitude }}
                radius={40}
                fillColor="rgba(180,35,24,0.1)"
                strokeColor={C.red}
                strokeWidth={1}
              />
            </MapView>
          </>
        )}

        <View style={styles.divider} />

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Severity</Text>
            <Text style={[styles.metaValue, { color: sev.color }]}>{data.severity} / 5</Text>
          </View>
          <View style={styles.metaSep} />
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Status</Text>
            <Text style={[styles.metaValue, { color: C.amber }]}>Pending</Text>
          </View>
          <View style={styles.metaSep} />
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Review</Text>
            <Text style={[styles.metaValue, { color: C.accent }]}>AI triaged</Text>
          </View>
        </View>
      </View>

      <View style={styles.rcFooter}>
        <TouchableOpacity style={styles.primaryBtn} onPress={onReset} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Report another issue</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

// ─── AUTH SCREEN (login / register) ──────────────────────────────────────────
function AuthScreen({ onAuthenticated }) {
  const [mode, setMode]         = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const submit = async () => {
    if (!username.trim() || !password) {
      setError('Enter a username and password.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const endpoint = mode === 'login' ? '/api/auth/citizen/login' : '/api/auth/citizen/register';
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Something went wrong.');
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(data.citizen));
      onAuthenticated(data.citizen);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.authScreen}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      <ScrollView contentContainerStyle={styles.authInner} keyboardShouldPersistTaps="handled">
        <View style={styles.authBrandRow}>
          <BrandMark size={36} />
          <Text style={styles.authTitle}>CivicPulse</Text>
        </View>
        <Text style={styles.authSub}>
          {mode === 'login'
            ? 'Sign in to report local issues and track your points.'
            : 'Create an account to start reporting civic issues and earning points.'}
        </Text>

        <View style={styles.formCard}>
          <View style={styles.fieldGroup}>
            <Text style={styles.inputLabel}>Username</Text>
            <TextInput
              style={styles.authInput}
              value={username}
              onChangeText={setUsername}
              placeholder="e.g. jane_civic"
              placeholderTextColor={C.textSubtle}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.inputLabel}>Password</Text>
            <TextInput
              style={styles.authInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              placeholderTextColor={C.textSubtle}
              secureTextEntry
            />
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity style={styles.primaryBtn} onPress={submit} disabled={loading} activeOpacity={0.85}>
            {loading
              ? <ActivityIndicator size="small" color="#FFFFFF" />
              : <Text style={styles.primaryBtnText}>{mode === 'login' ? 'Sign in' : 'Create account'}</Text>
            }
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
          disabled={loading}
          style={styles.switchWrap}
        >
          <Text style={styles.authSwitch}>
            {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── POINTS / STREAK CHIP ─────────────────────────────────────────────────────
function PointsChip({ citizen, onLogout, overCamera = false }) {
  if (!citizen) return null;
  return (
    <TouchableOpacity
      style={[styles.pointsChip, overCamera && styles.pointsChipCamera]}
      onPress={onLogout}
      activeOpacity={0.75}
    >
      <Text style={[styles.pointsChipText, overCamera && { color: '#FFFFFF' }]}>
        {citizen.points ?? 0} pts
      </Text>
      {citizen.streak > 0 && (
        <>
          <View style={[styles.chipSep, overCamera && { backgroundColor: 'rgba(255,255,255,0.35)' }]} />
          <Text style={[styles.pointsChipStreak, overCamera && { color: '#FDE68A' }]}>
            {citizen.streak}d
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

// ─── PERMISSION SCREEN ───────────────────────────────────────────────────────
function PermissionScreen({ onRequest }) {
  return (
    <SafeAreaView style={styles.permScreen}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      <View style={styles.permInner}>
        <View style={styles.authBrandRow}>
          <BrandMark size={36} />
          <Text style={styles.authTitle}>CivicPulse</Text>
        </View>
        <Text style={styles.authSub}>
          Report local infrastructure problems with a photo and GPS location.
        </Text>

        <View style={styles.permCard}>
          {[
            { title: 'Camera access', desc: 'Capture a photo of the issue on site.' },
            { title: 'Location access', desc: 'Pin the exact coordinates so crews can find it.' },
          ].map((item, idx) => (
            <View key={item.title} style={[styles.permRow, idx > 0 && styles.permRowBorder]}>
              <View style={styles.permBullet} />
              <View style={{ flex: 1 }}>
                <Text style={styles.permItemTitle}>{item.title}</Text>
                <Text style={styles.permItemDesc}>{item.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={onRequest} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Allow access and continue</Text>
        </TouchableOpacity>
        <Text style={styles.permNote}>
          Photos are analyzed to categorize issues. We never sell your data.
        </Text>
      </View>
    </SafeAreaView>
  );
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export default function CitizenApp() {
  const [permission, requestPermission] = useCameraPermissions();
  const [stage, setStage]               = useState('camera'); // camera | preview | result
  const [gpsCoords, setGpsCoords]       = useState(null);
  const [capturedPhoto, setCapturedPhoto] = useState(null);
  const [loading, setLoading]           = useState(false);
  const [loadingMsg, setLoadingMsg]     = useState('');
  const [result, setResult]             = useState(null);
  const [gamification, setGamification] = useState(null);
  const cameraRef = useRef(null);

  const [citizen, setCitizen]               = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(SESSION_KEY);
        if (stored) setCitizen(JSON.parse(stored));
      } catch (e) {
        console.warn('Could not load saved session:', e.message);
      } finally {
        setSessionChecked(true);
      }
    })();
  }, []);

  const handleLogout = () => {
    Alert.alert('Sign out', 'Do you want to sign out of your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => AsyncStorage.removeItem(SESSION_KEY).finally(() => setCitizen(null)),
      },
    ]);
  };

  if (!sessionChecked) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!citizen) return <AuthScreen onAuthenticated={setCitizen} />;
  if (!permission) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!permission.granted) return <PermissionScreen onRequest={requestPermission} />;

  // Step 1: Snap + lock GPS → show preview
  const snapAndPreview = async () => {
    if (!cameraRef.current || loading) return;
    setLoading(true);
    setLoadingMsg('Getting GPS fix…');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Location permission denied');
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });

      setLoadingMsg('Capturing photo…');
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.5 });

      setGpsCoords(loc.coords);
      setCapturedPhoto(photo.base64);
      setStage('preview');
    } catch (e) {
      Alert.alert('Could not capture', e.message);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  // Step 2: Re-lock GPS without re-snapping
  const relockGps = async () => {
    setLoading(true);
    setLoadingMsg('Re-locking GPS…');
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setGpsCoords(loc.coords);
    } catch (e) {
      Alert.alert('GPS error', e.message);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  // Step 3: Send to backend
  const submitReport = async () => {
    setLoading(true);
    setLoadingMsg('Analyzing and filing report…');
    try {
      const response = await fetch(`${API_BASE}/api/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: capturedPhoto,
          latitude: gpsCoords.latitude,
          longitude: gpsCoords.longitude,
          citizenId: citizen.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Server error');
      setResult(data);
      if (data.gamification) {
        setGamification(data.gamification);
        const updated = {
          ...citizen,
          points: data.gamification.totalPoints,
          streak: data.gamification.streak,
          totalReports: (citizen.totalReports ?? 0) + 1,
        };
        setCitizen(updated);
        AsyncStorage.setItem(SESSION_KEY, JSON.stringify(updated)).catch(() => {});
      }
      setStage('result');
    } catch (e) {
      Alert.alert('Could not file report', e.message);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  const reset = () => {
    setStage('camera');
    setGpsCoords(null);
    setCapturedPhoto(null);
    setResult(null);
    setGamification(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar
        barStyle={stage === 'camera' ? 'light-content' : 'dark-content'}
        backgroundColor={stage === 'camera' ? '#000000' : C.bg}
      />

      {/* ── CAMERA ── */}
      {stage === 'camera' && (
        <View style={{ flex: 1, backgroundColor: '#000000' }}>
          <CameraView style={StyleSheet.absoluteFill} ref={cameraRef} />
          <View style={styles.cameraTopScrim} pointerEvents="none" />
          <View style={styles.cameraBottomScrim} pointerEvents="none" />

          <SafeAreaView style={styles.topBarCamera}>
            <View style={styles.brandRow}>
              <BrandMark size={24} light />
              <Text style={styles.wordmarkLight}>CivicPulse</Text>
            </View>
            <PointsChip citizen={citizen} onLogout={handleLogout} overCamera />
          </SafeAreaView>

          <View style={styles.bottomControls}>
            <Text style={styles.captureHint}>
              {loading ? loadingMsg : 'Frame the issue clearly and tap to capture'}
            </Text>
            <TouchableOpacity
              style={styles.shutterOuter}
              onPress={snapAndPreview}
              disabled={loading}
              activeOpacity={0.85}
            >
              <View style={[styles.shutterInner, loading && { backgroundColor: 'rgba(255,255,255,0.6)' }]}>
                {loading && <ActivityIndicator size="small" color={C.accent} />}
              </View>
            </TouchableOpacity>
            <Text style={styles.captureSubhint}>GPS location captured automatically</Text>
          </View>
        </View>
      )}

      {/* ── GPS PREVIEW ── */}
      {stage === 'preview' && gpsCoords && (
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={styles.topBar}>
            <TouchableOpacity onPress={reset} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.backText}>Retake</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Review location</Text>
            <View style={{ width: 52 }} />
          </View>
          <ScrollView contentContainerStyle={styles.scrollContent}>
            <LocationPreview
              coords={gpsCoords}
              onConfirm={submitReport}
              onRetry={relockGps}
              loading={loading}
            />
            {loading && (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={C.accent} />
                <Text style={styles.loadingText}>{loadingMsg}</Text>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      )}

      {/* ── RESULT ── */}
      {stage === 'result' && result && (
        <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <BrandMark size={22} />
              <Text style={styles.wordmark}>CivicPulse</Text>
            </View>
            <PointsChip citizen={citizen} onLogout={handleLogout} />
          </View>
          <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: 40 }]}>
            <ResultCard data={result} coords={gpsCoords} gamification={gamification} onReset={reset} />
          </ScrollView>
        </SafeAreaView>
      )}
    </View>
  );
}

// ─── STYLES ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scrollContent: { padding: 16, paddingTop: 14 },
  brandRow:      { flexDirection: 'row', alignItems: 'center', gap: 8 },

  // Auth & Permission shared
  authScreen:   { flex: 1, backgroundColor: C.bg },
  authInner:    { flexGrow: 1, justifyContent: 'center', padding: 24 },
  authBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10, justifyContent: 'center' },
  authTitle:    { fontSize: 26, fontWeight: '700', color: C.text, letterSpacing: -0.5 },
  authSub:      { fontSize: 14, color: C.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  formCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
    shadowColor: '#1B1C1A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  fieldGroup:  { marginBottom: 14 },
  inputLabel:  { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 6 },
  authInput: {
    backgroundColor: C.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: C.text,
    fontSize: 15,
  },
  errorBox: {
    backgroundColor: C.redSoft,
    borderWidth: 1,
    borderColor: C.redBorder,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 14,
  },
  errorText:   { color: C.red, fontSize: 13, fontWeight: '500' },
  switchWrap:  { paddingVertical: 18, alignItems: 'center' },
  authSwitch:  { color: C.accent, fontSize: 14, fontWeight: '600' },

  permScreen: { flex: 1, backgroundColor: C.bg },
  permInner:  { flex: 1, justifyContent: 'center', padding: 24 },
  permCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 20,
    overflow: 'hidden',
  },
  permRow:       { flexDirection: 'row', alignItems: 'flex-start', padding: 16, gap: 12 },
  permRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
  permBullet:    { width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent, marginTop: 6 },
  permItemTitle: { fontSize: 14, fontWeight: '600', color: C.text, marginBottom: 2 },
  permItemDesc:  { fontSize: 13, color: C.textMuted, lineHeight: 18 },
  permNote:      { color: C.textSubtle, fontSize: 12, textAlign: 'center', lineHeight: 17, marginTop: 14 },

  // Buttons
  primaryBtn: {
    backgroundColor: C.accent,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnFlex: {
    flex: 1.4,
    backgroundColor: C.accent,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: C.surface,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  secondaryBtnText: { color: C.text, fontWeight: '600', fontSize: 14 },

  // Top bar
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: Platform.OS === 'android' ? 42 : 12,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  topBarCamera: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    paddingTop: Platform.OS === 'android' ? 42 : 12,
  },
  wordmark:      { fontSize: 16, fontWeight: '700', color: C.text, letterSpacing: -0.3 },
  wordmarkLight: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.3 },
  headerTitle:   { fontSize: 15, fontWeight: '600', color: C.text },
  backText:      { fontSize: 14, fontWeight: '600', color: C.accent },

  // Points chip
  pointsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.surfaceAlt,
    borderColor: C.border,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  pointsChipCamera: {
    backgroundColor: 'rgba(20,22,20,0.52)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  pointsChipText:   { color: C.text, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  pointsChipStreak: { color: C.orange, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chipSep:          { width: 1, height: 12, backgroundColor: C.borderStrong },

  // Camera
  cameraTopScrim: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 120,
    backgroundColor: 'rgba(0,0,0,0.34)',
  },
  cameraBottomScrim: {
    position: 'absolute', bottom: 0, left: 0, right: 0, height: 210,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  bottomControls: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    alignItems: 'center',
    paddingBottom: Platform.OS === 'ios' ? 42 : 34,
    paddingTop: 16,
  },
  captureHint: { color: '#FFFFFF', fontSize: 14, fontWeight: '500', marginBottom: 20, textAlign: 'center', paddingHorizontal: 24 },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 4,
  },
  shutterInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureSubhint: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 14 },

  // Cards (Location Preview & Result)
  card: {
    backgroundColor: C.surface,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border,
    shadowColor: '#1B1C1A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  cardHeaderTitle: { fontSize: 14, fontWeight: '600', color: C.text },
  statusDotGreen:  { width: 7, height: 7, borderRadius: 3.5, backgroundColor: C.green },
  miniMap:         { height: 220, width: '100%' },
  coordRow:        { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: C.border },
  coordItem:       { flex: 1, alignItems: 'center' },
  coordSep:        { width: 1, backgroundColor: C.border },
  coordLabel:      { fontSize: 11, color: C.textMuted, fontWeight: '500', marginBottom: 2 },
  coordValue:      { fontSize: 13, color: C.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
  lpActions:       { flexDirection: 'row', padding: 16, gap: 10 },
  loadingRow:      { marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText:     { color: C.textMuted, fontSize: 13, fontWeight: '500' },

  // Result card
  pointsBanner: {
    backgroundColor: C.amberSoft,
    borderBottomWidth: 1,
    borderBottomColor: C.amberBorder,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  pointsBannerMain: { color: C.amber, fontSize: 15, fontWeight: '700' },
  pointsBannerSub:  { color: C.textMuted, fontSize: 12, marginTop: 2 },
  rcHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surfaceAlt,
  },
  rcLabel:  { color: C.textMuted, fontSize: 11, fontWeight: '500', marginBottom: 2 },
  rcTicket: { color: C.text, fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  filedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.greenSoft,
    borderWidth: 1,
    borderColor: C.greenBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  filedBadgeText: { fontSize: 12, fontWeight: '600', color: C.green },
  rcBody:         { padding: 18 },
  rcCategory:     { fontSize: 24, fontWeight: '700', color: C.text, letterSpacing: -0.4, marginBottom: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeDot:      { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  badgeText:     { fontSize: 12, fontWeight: '600' },
  divider:       { height: 1, backgroundColor: C.border, marginVertical: 16 },
  sectionLabel:  { fontSize: 12, fontWeight: '600', color: C.textMuted, marginBottom: 6 },
  rcDescription: { fontSize: 14, color: C.text, lineHeight: 21 },
  resultMap:     { height: 160, borderRadius: 8, overflow: 'hidden', marginTop: 4 },
  metaRow:       { flexDirection: 'row', alignItems: 'center' },
  metaItem:      { flex: 1, alignItems: 'center' },
  metaSep:       { width: 1, height: 28, backgroundColor: C.border },
  metaLabel:     { fontSize: 11, color: C.textMuted, fontWeight: '500', marginBottom: 2 },
  metaValue:     { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rcFooter:      { padding: 16, paddingTop: 0 },
});
