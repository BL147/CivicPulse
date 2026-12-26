/**
 * CivicPulse — Worker App (worker.js)
 * Install deps: expo install @react-native-async-storage/async-storage
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, ActivityIndicator,
  SafeAreaView, ScrollView, FlatList, StatusBar, Platform, Alert, Linking, TextInput,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import MapView, { Marker, Circle, Polyline } from 'react-native-maps';

// ─── CONFIG ───────────────────────────────────────────────────────────────────
const API_BASE    = 'https://civicpulse-s6ax.onrender.com'; // ← replace with your LAN IP
const SESSION_KEY = 'civicpulse_worker';

// Set to true while testing indoors so the geofence doesn't block you
const DEV_MODE = true;

// ─── THEME (Light, calm, municipal) ───────────────────────────────────────────
const C = {
  bg:           '#F7F6F3',
  surface:      '#FFFFFF',
  surfaceAlt:   '#F1F0EC',
  border:       '#E2E0D8',
  borderStrong: '#CBC8BE',

  text:         '#1B1C1A',
  textMuted:    '#5B5D56',
  textSubtle:   '#6B6D66',

  teal:         '#1B6B5F',
  tealSoft:     '#E6F2F0',
  tealBorder:   '#B0D4CE',

  blue:         '#1F4E79',
  blueSoft:     '#EAF0F6',
  blueBorder:   '#B8CCE0',

  amber:        '#9A6000',
  amberSoft:    '#FDF5E6',
  amberBorder:  '#E8CFA0',

  orange:       '#B54708',
  orangeSoft:   '#FEF3EB',
  orangeBorder: '#F2CEB4',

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
function BrandMark({ size = 26, light = false }) {
  const inner = Math.round(size * 0.36);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.25),
        backgroundColor: light ? 'rgba(255,255,255,0.2)' : C.teal,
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

// ─── HAVERSINE ────────────────────────────────────────────────────────────────
function haversineMeters(lat1, lon1, lat2, lon2) {
  const R    = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a    = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
    * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── STATUS BADGE ─────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const map = {
    pending:     { color: C.amber, bg: C.amberSoft, border: C.amberBorder, label: 'Pending' },
    assigned:    { color: C.blue,  bg: C.blueSoft,  border: C.blueBorder,  label: 'Assigned' },
    in_progress: { color: C.teal,  bg: C.tealSoft,  border: C.tealBorder,  label: 'In progress' },
    resolved:    { color: C.green, bg: C.greenSoft, border: C.greenBorder, label: 'Resolved' },
    rejected:    { color: C.red,   bg: C.redSoft,   border: C.redBorder,   label: 'Rejected' },
  };
  const m = map[status] ?? {
    color: C.textMuted,
    bg: C.surfaceAlt,
    border: C.border,
    label: status ? status.replace('_', ' ') : '—',
  };
  return (
    <View style={[styles.badge, { backgroundColor: m.bg, borderColor: m.border }]}>
      <View style={[styles.badgeDot, { backgroundColor: m.color }]} />
      <Text style={[styles.badgeText, { color: m.color }]}>{m.label}</Text>
    </View>
  );
}

// ─── SEVERITY PILL ────────────────────────────────────────────────────────────
function SeverityBadge({ severity }) {
  const s = SEVERITY_META[severity] || {
    color: C.textMuted, bg: C.surfaceAlt, border: C.border, label: 'Unknown',
  };
  return (
    <View style={[styles.badge, { backgroundColor: s.bg, borderColor: s.border }]}>
      <Text style={[styles.badgeText, { color: s.color }]}>Sev {severity}/5 · {s.label}</Text>
    </View>
  );
}

// ─── ISSUE ROW ────────────────────────────────────────────────────────────────
function IssueRow({ issue, onPress }) {
  return (
    <TouchableOpacity style={styles.issueRow} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.issueRowTop}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.issueCat} numberOfLines={1}>{issue.category}</Text>
          <Text style={styles.issueId}>#{issue.id?.slice(-5).toUpperCase()}</Text>
        </View>
        <StatusBadge status={issue.status} />
      </View>

      <Text style={styles.issueDesc} numberOfLines={2}>{issue.description}</Text>

      <View style={styles.issueRowBottom}>
        <SeverityBadge severity={issue.severity} />
        <Text style={styles.issueDistance}>
          {issue.distance != null ? `${Math.round(issue.distance)}m away` : 'Locating…'}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── ISSUE DETAIL SCREEN ──────────────────────────────────────────────────────
function IssueDetailScreen({ issue, workerCoords, workerId, onBack, onRefresh }) {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [mode, setMode]                 = useState('detail'); // detail | camera | uploading | done
  const [distance, setDistance]         = useState(null);
  const [verifyResult, setVerifyResult] = useState(null);
  const [cameraReady, setCameraReady]   = useState(false);
  const cameraRef = useRef(null);

  useEffect(() => {
    if (!workerCoords || issue.latitude == null || issue.longitude == null) return;
    const d = haversineMeters(
      workerCoords.latitude, workerCoords.longitude,
      issue.latitude, issue.longitude,
    );
    setDistance(d);
  }, [workerCoords, issue.latitude, issue.longitude]);

  const insideGeofence = DEV_MODE || (distance !== null && distance <= 10);
  const sev = SEVERITY_META[issue.severity] || {
    color: C.textMuted, bg: C.surfaceAlt, border: C.border, label: 'Unknown',
  };

  const openMapsNavigation = () => {
    const { latitude, longitude } = issue;
    const url = Platform.OS === 'ios'
      ? `maps://?daddr=${latitude},${longitude}&dirflg=d`
      : `google.navigation:q=${latitude},${longitude}`;
    Linking.canOpenURL(url).then(supported => {
      if (supported) {
        Linking.openURL(url);
      } else {
        Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`);
      }
    });
  };

  const openCamera = async () => {
    if (!DEV_MODE && !insideGeofence) {
      const dist = distance !== null ? Math.round(distance) : '?';
      Alert.alert(
        'Too far away',
        `You need to be within 10m of the issue.\nYou are currently ${dist}m away.`,
        [{ text: 'OK' }],
      );
      return;
    }
    if (!cameraPermission?.granted) {
      const { granted } = await requestCameraPermission();
      if (!granted) {
        Alert.alert('Camera permission denied', 'Please enable camera access in your device settings.');
        return;
      }
    }
    setMode('camera');
  };

  const submitProof = async () => {
    if (!cameraRef.current) {
      Alert.alert('Error', 'Camera is not ready yet. Please wait a moment and try again.');
      return;
    }
    if (!cameraReady) {
      Alert.alert('Error', 'Camera is still initialising. Please wait a second and try again.');
      return;
    }

    // Capture the photo FIRST, then switch screens so CameraView stays mounted during capture.
    let photo;
    try {
      photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.5 });
    } catch (captureErr) {
      console.error('Capture error:', captureErr.message);
      Alert.alert('Camera error', 'Could not take photo. Please go back and try again.');
      return;
    }

    if (!photo?.base64) {
      Alert.alert('Camera error', 'No image data returned. Please try again.');
      return;
    }

    setMode('uploading');

    try {
      const res = await fetch(`${API_BASE}/api/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueId:             issue.id,
          workerId:            workerId,
          newFixedImageBase64: photo.base64,
          latitude:            workerCoords?.latitude,
          longitude:           workerCoords?.longitude,
        }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        const raw = await res.text();
        throw new Error(`Server returned unexpected response: ${raw.slice(0, 120)}`);
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Server error ${res.status}`);

      setVerifyResult(data);
      setMode('done');
      onRefresh?.();
    } catch (e) {
      console.error('submitProof error:', e.message);
      Alert.alert('Upload failed', e.message);
      setMode('camera');
    }
  };

  // ── CAMERA SCREEN ─────────────────────────────────────────────────────────────
  if (mode === 'camera') {
    return (
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <CameraView style={StyleSheet.absoluteFill} ref={cameraRef} onCameraReady={() => setCameraReady(true)} />
        <View style={styles.cameraTopScrim} pointerEvents="none" />
        <View style={styles.cameraBottomScrim} pointerEvents="none" />

        <SafeAreaView style={styles.topBarCamera}>
          <TouchableOpacity onPress={() => setMode('detail')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.backTextLight}>Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitleLight}>Proof photo</Text>
          <View style={{ width: 44 }} />
        </SafeAreaView>

        <View style={styles.cameraHint}>
          <Text style={styles.cameraHintText}>Photograph the completed repair</Text>
          <Text style={styles.cameraHintSub}>
            {issue.category} — match the original angle if possible
          </Text>
          {DEV_MODE && (
            <View style={styles.devBadge}>
              <Text style={styles.devBadgeText}>Dev mode: geofence bypassed</Text>
            </View>
          )}
        </View>

        <View style={styles.cameraControls}>
          <TouchableOpacity style={styles.shutterOuter} onPress={submitProof} activeOpacity={0.85}>
            <View style={styles.shutterInner} />
          </TouchableOpacity>
          <Text style={styles.snapHint}>Tap to submit proof</Text>
        </View>
      </View>
    );
  }

  // ── UPLOADING SCREEN ──────────────────────────────────────────────────────────
  if (mode === 'uploading') {
    return (
      <View style={styles.centeredScreen}>
        <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
        <ActivityIndicator size="large" color={C.teal} />
        <Text style={styles.uploadingText}>Reviewing proof photo…</Text>
        <Text style={styles.uploadingSubtext}>Comparing before and after images</Text>
      </View>
    );
  }

  // ── DONE SCREEN ───────────────────────────────────────────────────────────────
  if (mode === 'done' && verifyResult) {
    const verified = verifyResult.isFixed;
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.backText}>Issues</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Verification result</Text>
          <View style={{ width: 48 }} />
        </View>
        <ScrollView contentContainerStyle={styles.doneContainer}>
          <View style={styles.doneCard}>
            <View
              style={[
                styles.resultStatusPill,
                {
                  backgroundColor: verified ? C.greenSoft : C.redSoft,
                  borderColor: verified ? C.greenBorder : C.redBorder,
                },
              ]}
            >
              <View style={[styles.badgeDot, { backgroundColor: verified ? C.green : C.red }]} />
              <Text style={[styles.resultStatusText, { color: verified ? C.green : C.red }]}>
                {verified ? 'Fix verified' : 'Not verified'}
              </Text>
            </View>

            <Text style={styles.doneTitle}>
              {verified ? 'Work confirmed' : 'Additional photo needed'}
            </Text>
            <Text style={styles.doneConf}>
              Confidence score: {verifyResult.confidenceScore}%
            </Text>

            <View style={styles.divider} />

            <Text style={styles.sectionLabel}>Summary</Text>
            <Text style={styles.doneReasonText}>{verifyResult.reason}</Text>

            {verifyResult.afterImageUrl ? (
              <>
                <View style={styles.divider} />
                <Text style={styles.sectionLabel}>Stored proof URL</Text>
                <Text style={styles.afterUrlVal} numberOfLines={2}>{verifyResult.afterImageUrl}</Text>
              </>
            ) : null}
          </View>

          {!verified && (
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setMode('camera')} activeOpacity={0.85}>
              <Text style={styles.primaryBtnText}>Retake proof photo</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.secondaryBtn} onPress={onBack} activeOpacity={0.75}>
            <Text style={styles.secondaryBtnText}>Back to assigned issues</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── DETAIL SCREEN ─────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={styles.backText}>Issues</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Issue details</Text>
        <StatusBadge status={issue.status} />
      </View>

      <ScrollView contentContainerStyle={styles.detailScroll}>
        <View style={styles.detailCard}>
          <View style={styles.detailTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailCat}>{issue.category}</Text>
              <Text style={styles.detailId}>Ticket #{issue.id?.slice(-8).toUpperCase()}</Text>
            </View>
            <View style={[styles.sevBox, { backgroundColor: sev.bg, borderColor: sev.border }]}>
              <Text style={[styles.sevBoxNum, { color: sev.color }]}>{issue.severity}/5</Text>
              <Text style={[styles.sevBoxLabel, { color: sev.color }]}>{sev.label}</Text>
            </View>
          </View>

          <View style={styles.divider} />
          <Text style={styles.sectionLabel}>Description</Text>
          <Text style={styles.detailDesc}>{issue.description}</Text>

          {issue.workerNote ? (
            <>
              <View style={styles.divider} />
              <Text style={styles.sectionLabel}>Note from admin</Text>
              <View style={styles.noteBox}>
                <Text style={styles.noteText}>{issue.workerNote}</Text>
              </View>
            </>
          ) : null}
        </View>

        <View style={styles.mapCard}>
          <View style={styles.mapCardHeader}>
            <Text style={styles.sectionLabelNoMargin}>Site location</Text>
            <Text style={styles.coordsSmall}>
              {issue.latitude?.toFixed(5)}, {issue.longitude?.toFixed(5)}
            </Text>
          </View>
          <MapView
            style={styles.detailMap}
            initialRegion={{
              latitude: issue.latitude,
              longitude: issue.longitude,
              latitudeDelta: workerCoords
                ? Math.max(Math.abs(workerCoords.latitude - issue.latitude) * 3, 0.005)
                : 0.01,
              longitudeDelta: workerCoords
                ? Math.max(Math.abs(workerCoords.longitude - issue.longitude) * 3, 0.005)
                : 0.01,
            }}
            mapType="standard"
            userInterfaceStyle="light"
          >
            <Marker
              coordinate={{ latitude: issue.latitude, longitude: issue.longitude }}
              pinColor={C.red}
              title={issue.category}
              description={issue.description}
            />
            <Circle
              center={{ latitude: issue.latitude, longitude: issue.longitude }}
              radius={10}
              fillColor="rgba(180,35,24,0.12)"
              strokeColor={C.red}
              strokeWidth={1.5}
            />
            {workerCoords && (
              <>
                <Marker
                  coordinate={{ latitude: workerCoords.latitude, longitude: workerCoords.longitude }}
                  pinColor={C.teal}
                  title="You"
                />
                <Polyline
                  coordinates={[
                    { latitude: workerCoords.latitude, longitude: workerCoords.longitude },
                    { latitude: issue.latitude, longitude: issue.longitude },
                  ]}
                  strokeColor={C.teal}
                  strokeWidth={2}
                  lineDashPattern={[6, 4]}
                />
              </>
            )}
          </MapView>

          <View style={styles.distanceBar}>
            <View style={[styles.distanceDot, { backgroundColor: insideGeofence ? C.green : C.amber }]} />
            <Text style={[styles.distanceText, { color: insideGeofence ? C.green : C.text }]}>
              {DEV_MODE
                ? 'Dev mode enabled — geofence bypassed'
                : distance !== null
                  ? insideGeofence
                    ? 'Within 10m geofence — ready to submit proof'
                    : `${Math.round(distance)}m away (move within 10m to unlock)`
                  : 'Calculating distance…'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, !insideGeofence && styles.primaryBtnDisabled]}
          onPress={openCamera}
          activeOpacity={0.85}
        >
          <Text style={[styles.primaryBtnText, !insideGeofence && { color: C.textMuted }]}>
            {insideGeofence
              ? 'Submit proof of fix'
              : `Move within ${distance != null ? Math.round(distance) : '?'}m to unlock`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryBtn} onPress={openMapsNavigation} activeOpacity={0.75}>
          <Text style={styles.secondaryBtnText}>Open directions in Maps</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── LOGIN SCREEN ─────────────────────────────────────────────────────────────
function WorkerLoginScreen({ onAuthenticated }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState('');

  const submit = async () => {
    if (!username.trim() || !password) {
      setError('Enter your username and password.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/worker/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Login failed.');
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(data.worker));
      onAuthenticated(data.worker);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.loginScreen}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      <ScrollView contentContainerStyle={styles.loginInner} keyboardShouldPersistTaps="handled">
        <View style={styles.loginBrandRow}>
          <BrandMark size={36} />
          <Text style={styles.loginTitle}>CivicPulse</Text>
        </View>
        <Text style={styles.loginSub}>
          Field worker sign-in. Contact your admin if you need an account.
        </Text>

        <View style={styles.formCard}>
          <View style={styles.fieldGroup}>
            <Text style={styles.inputLabel}>Username</Text>
            <TextInput
              style={styles.loginInput}
              value={username}
              onChangeText={setUsername}
              placeholder="e.g. r.kumar"
              placeholderTextColor={C.textSubtle}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.fieldGroup}>
            <Text style={styles.inputLabel}>Password</Text>
            <TextInput
              style={styles.loginInput}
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
              : <Text style={styles.primaryBtnText}>Sign in</Text>
            }
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── MAIN WORKER APP ──────────────────────────────────────────────────────────
export default function WorkerApp() {
  const [issues, setIssues]               = useState([]);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [workerCoords, setWorkerCoords]   = useState(null);
  const [loading, setLoading]             = useState(true);
  const [refreshing, setRefreshing]       = useState(false);

  const [worker, setWorker]                 = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(SESSION_KEY);
        if (stored) setWorker(JSON.parse(stored));
      } catch (e) {
        console.warn('Could not load saved worker session:', e.message);
      } finally {
        setSessionChecked(true);
      }
    })();
  }, []);

  const handleLogout = () => {
    Alert.alert('Sign out', 'Do you want to end your session?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => AsyncStorage.removeItem(SESSION_KEY).finally(() => setWorker(null)),
      },
    ]);
  };

  const fetchIssues = useCallback(async (workerId) => {
    if (!workerId) return;
    try {
      const res  = await fetch(`${API_BASE}/api/issues?workerId=${workerId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to fetch issues');
      setIssues(data.issues ?? []);
    } catch (e) {
      console.error('fetchIssues error:', e.message);
      Alert.alert('Connection error', `Could not load issues: ${e.message}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!worker) return;
    let sub;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location required', 'This app needs location access to verify you are at the issue site.');
        return;
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 2 },
        (loc) => setWorkerCoords(loc.coords),
      );
    })();
    fetchIssues(worker.id);
    return () => sub?.remove();
  }, [worker]);

  const enrichedIssues = issues
    .map(issue => ({
      ...issue,
      distance: workerCoords
        ? haversineMeters(workerCoords.latitude, workerCoords.longitude, issue.latitude, issue.longitude)
        : null,
    }))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));

  if (!sessionChecked) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (!worker) return <WorkerLoginScreen onAuthenticated={setWorker} />;

  if (selectedIssue) {
    return (
      <IssueDetailScreen
        issue={selectedIssue}
        workerCoords={workerCoords}
        workerId={worker.id}
        onBack={() => setSelectedIssue(null)}
        onRefresh={() => fetchIssues(worker.id)}
      />
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />

      {/* Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <BrandMark size={24} />
          <View>
            <Text style={styles.wordmark}>CivicPulse</Text>
            <Text style={styles.roleTag}>{worker.name || 'Field worker'}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.signOutChip} onPress={handleLogout} activeOpacity={0.75}>
          <View style={[styles.badgeDot, { backgroundColor: C.teal }]} />
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </View>

      {/* GPS strip */}
      <View style={styles.gpsStrip}>
        {workerCoords ? (
          <>
            <View style={[styles.badgeDot, { backgroundColor: C.green }]} />
            <Text style={styles.gpsText}>
              GPS locked · {workerCoords.latitude.toFixed(5)}, {workerCoords.longitude.toFixed(5)}
            </Text>
          </>
        ) : (
          <>
            <ActivityIndicator size="small" color={C.amber} style={{ marginRight: 6 }} />
            <Text style={[styles.gpsText, { color: C.amber }]}>Acquiring GPS signal…</Text>
          </>
        )}
        {DEV_MODE && <Text style={styles.devInlineTag}>Dev</Text>}
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        {[
          {
            label: 'Assigned',
            value: enrichedIssues.filter(i => i.status === 'assigned' || i.status === 'in_progress').length,
            color: C.blue,
          },
          {
            label: 'Resolved',
            value: enrichedIssues.filter(i => i.status === 'resolved').length,
            color: C.green,
          },
          {
            label: 'High priority',
            value: enrichedIssues.filter(i => i.severity >= 4).length,
            color: C.red,
          },
        ].map(({ label, value, color }, idx) => (
          <View key={label} style={[styles.statCard, idx > 0 && styles.statCardBorder]}>
            <Text style={[styles.statValue, { color }]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
          </View>
        ))}
      </View>

      {/* Issue list */}
      {loading ? (
        <View style={styles.centeredScreen}>
          <ActivityIndicator size="large" color={C.teal} />
          <Text style={styles.uploadingText}>Loading assignments…</Text>
        </View>
      ) : enrichedIssues.length === 0 ? (
        <View style={styles.centeredScreen}>
          <Text style={styles.emptyTitle}>No assigned issues</Text>
          <Text style={styles.emptySubtitle}>You are caught up. Pull down or tap refresh to check again.</Text>
          <TouchableOpacity style={styles.refreshBtn} onPress={() => fetchIssues(worker.id)} activeOpacity={0.75}>
            <Text style={styles.refreshBtnText}>Refresh list</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={enrichedIssues}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <IssueRow issue={item} onPress={() => setSelectedIssue(item)} />
          )}
          contentContainerStyle={{ paddingBottom: 32 }}
          onRefresh={() => { setRefreshing(true); fetchIssues(worker.id); }}
          refreshing={refreshing}
          ItemSeparatorComponent={() => <View style={styles.listSeparator} />}
        />
      )}
    </SafeAreaView>
  );
}

// ─── STYLES ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },

  // Login screen
  loginScreen:   { flex: 1, backgroundColor: C.bg },
  loginInner:    { flexGrow: 1, justifyContent: 'center', padding: 24 },
  loginBrandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 10 },
  loginTitle:    { fontSize: 26, fontWeight: '700', color: C.text, letterSpacing: -0.5 },
  loginSub:      { fontSize: 14, color: C.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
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
  fieldGroup: { marginBottom: 14 },
  inputLabel: { fontSize: 13, fontWeight: '600', color: C.text, marginBottom: 6 },
  loginInput: {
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
  errorText: { color: C.red, fontSize: 13, fontWeight: '500' },

  // Top bars
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: Platform.OS === 'android' ? 42 : 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
  },
  topBarCamera: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
    paddingTop: Platform.OS === 'android' ? 42 : 12,
  },
  wordmark:         { fontSize: 15, fontWeight: '700', color: C.text, letterSpacing: -0.3 },
  roleTag:          { fontSize: 11, color: C.textMuted, fontWeight: '500' },
  headerTitle:      { fontSize: 15, fontWeight: '600', color: C.text },
  headerTitleLight: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  backText:         { color: C.teal, fontSize: 14, fontWeight: '600' },
  backTextLight:    { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  signOutChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.tealSoft,
    borderColor: C.tealBorder,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  signOutText: { fontSize: 12, fontWeight: '600', color: C.teal },

  // Badges
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeDot:  { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  badgeText: { fontSize: 11, fontWeight: '600' },

  // GPS strip
  gpsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: C.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  gpsText: {
    fontSize: 11,
    color: C.textMuted,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    flex: 1,
  },
  devInlineTag: {
    fontSize: 10,
    fontWeight: '600',
    color: C.red,
    backgroundColor: C.redSoft,
    borderWidth: 1,
    borderColor: C.redBorder,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
    overflow: 'hidden',
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  statCard:       { flex: 1, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center' },
  statCardBorder: { borderLeftWidth: 1, borderLeftColor: C.border },
  statValue:      { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel:      { fontSize: 11, color: C.textMuted, fontWeight: '500', marginTop: 1 },

  // Issue list
  issueRow: {
    backgroundColor: C.surface,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  listSeparator: { height: 1, backgroundColor: C.border },
  issueRowTop:   { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  issueCat:      { fontSize: 15, fontWeight: '600', color: C.text },
  issueId:       { fontSize: 11, color: C.textSubtle, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', marginTop: 1 },
  issueDesc:     { fontSize: 13, color: C.textMuted, lineHeight: 19, marginBottom: 10 },
  issueRowBottom:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  issueDistance: { fontSize: 12, color: C.textMuted, fontWeight: '500', fontVariant: ['tabular-nums'] },

  // Detail screen
  detailScroll: { padding: 16, paddingBottom: 40, gap: 12 },
  detailCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
  },
  detailTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  detailCat:    { fontSize: 20, fontWeight: '700', color: C.text, letterSpacing: -0.3 },
  detailId:     { fontSize: 12, color: C.textSubtle, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', marginTop: 2 },
  sevBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 66,
  },
  sevBoxNum:   { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sevBoxLabel: { fontSize: 10, fontWeight: '600', marginTop: 1 },
  divider:     { height: 1, backgroundColor: C.border, marginVertical: 14 },
  sectionLabel:{ fontSize: 12, fontWeight: '600', color: C.textMuted, marginBottom: 5 },
  sectionLabelNoMargin: { fontSize: 12, fontWeight: '600', color: C.textMuted },
  detailDesc:  { fontSize: 14, color: C.text, lineHeight: 21 },
  noteBox: {
    backgroundColor: C.surfaceAlt,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  noteText: { color: C.text, fontSize: 13, lineHeight: 19 },

  mapCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
  },
  mapCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  coordsSmall: { fontSize: 11, color: C.textSubtle, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  detailMap:   { height: 220, width: '100%' },
  distanceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: C.border,
    gap: 8,
  },
  distanceDot:  { width: 7, height: 7, borderRadius: 3.5 },
  distanceText: { fontSize: 12, fontWeight: '600', flex: 1 },

  // Buttons
  primaryBtn: {
    backgroundColor: C.teal,
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  primaryBtnDisabled: {
    backgroundColor: C.surfaceAlt,
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  secondaryBtn: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  secondaryBtnText: { color: C.text, fontWeight: '600', fontSize: 14 },

  // Camera
  cameraTopScrim: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 110,
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  cameraBottomScrim: {
    position: 'absolute', bottom: 0, left: 0, right: 0, height: 190,
    backgroundColor: 'rgba(0,0,0,0.52)',
  },
  cameraHint:     { position: 'absolute', top: Platform.OS === 'android' ? 104 : 84, left: 0, right: 0, alignItems: 'center', paddingHorizontal: 24 },
  cameraHintText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginBottom: 4, textAlign: 'center' },
  cameraHintSub:  { color: 'rgba(255,255,255,0.8)', fontSize: 12, textAlign: 'center' },
  devBadge: {
    marginTop: 10,
    backgroundColor: 'rgba(180,35,24,0.85)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  devBadgeText:   { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  cameraControls: { position: 'absolute', bottom: Platform.OS === 'ios' ? 42 : 34, left: 0, right: 0, alignItems: 'center' },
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
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF' },
  snapHint:     { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 12 },

  // Uploading / Done / Empty
  centeredScreen:   { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32, gap: 8, backgroundColor: C.bg },
  uploadingText:    { color: C.text, fontSize: 15, fontWeight: '600', marginTop: 8 },
  uploadingSubtext: { color: C.textMuted, fontSize: 13 },
  doneContainer:    { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 12 },
  doneCard: {
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
    marginBottom: 4,
  },
  resultStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 12,
  },
  resultStatusText: { fontSize: 12, fontWeight: '600' },
  doneTitle:        { fontSize: 22, fontWeight: '700', color: C.text, letterSpacing: -0.3 },
  doneConf:         { fontSize: 13, color: C.textMuted, marginTop: 3, fontVariant: ['tabular-nums'] },
  doneReasonText:   { color: C.text, fontSize: 14, lineHeight: 21 },
  afterUrlVal:      { fontSize: 12, color: C.teal, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

  emptyTitle:     { fontSize: 17, fontWeight: '600', color: C.text },
  emptySubtitle:  { fontSize: 13, color: C.textMuted, textAlign: 'center', lineHeight: 19, maxWidth: 260 },
  refreshBtn: {
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: C.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  refreshBtnText: { color: C.teal, fontWeight: '600', fontSize: 13 },
});
