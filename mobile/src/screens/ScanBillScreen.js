import React, { useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  ActivityIndicator, ScrollView, TextInput, Image,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { scanBill, addBill, listPolicies } from "../services/api";
import { useAuth } from "../context/AuthContext";

const GREEN = "#2e7d32";

// ─── Expense categories ───────────────────────────────────────────────────────
const CATEGORIES = [
  { value: "ta_own",          label: "TA Own Vehicle", icon: "car-side",      color: "#1976d2", kmBased: true },
  { value: "ta_hired",        label: "TA Hired/Bus",   icon: "bus",           color: "#0288d1" },
  { value: "food",            label: "Food / DA",      icon: "food",          color: "#388e3c" },
  { value: "hotel",           label: "Hotel",          icon: "bed",           color: "#7b1fa2" },
  { value: "farmer_meeting",  label: "Farmer Meeting", icon: "account-group", color: "#f57c00" },
  { value: "other",           label: "Other",          icon: "dots-horizontal",color: "#757575" },
];

export default function ScanBillScreen({ route, navigation }) {
  const { claimId } = route.params;
  const { user } = useAuth();

  const [imageUri, setImageUri] = useState(null);
  const [imageName, setImageName] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [ocr, setOcr] = useState(null);

  // Form state
  const [vendorName, setVendorName] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("food");
  const [purpose, setPurpose] = useState("");
  const [fromLocation, setFromLocation] = useState("");
  const [toLocation, setToLocation] = useState("");
  const [distanceKm, setDistanceKm] = useState("");
  const [kmRate, setKmRate] = useState(""); // auto-filled from policy
  const [notes, setNotes] = useState("");

  // GPS state
  const [gps, setGps] = useState(null); // { lat, lng, accuracy, address }

  const selectedCat = CATEGORIES.find((c) => c.value === category);

  // ── GPS capture ─────────────────────────────────────────────────────────────
  const captureGps = async () => {
    setGpsLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("GPS permission denied", "Enable location in settings to auto-tag bills.");
        setGpsLoading(false);
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude, accuracy } = loc.coords;

      // Reverse geocode to get address
      let address = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      try {
        const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });
        if (place) {
          address = [place.name, place.street, place.city, place.region]
            .filter(Boolean)
            .join(", ");
        }
      } catch (_) {}

      setGps({ lat: latitude, lng: longitude, accuracy, address });

      // Auto-fill From Location for travel categories if empty
      if (!fromLocation && (category === "ta_own" || category === "ta_hired")) {
        setFromLocation(address);
      }
    } catch (e) {
      Alert.alert("GPS Error", "Could not get location. Try again.");
    } finally {
      setGpsLoading(false);
    }
  };

  // ── Own-vehicle: auto-calc amount from km × rate ──────────────────────────
  const calcOwnVehicleAmount = (km, rate) => {
    const k = parseFloat(km);
    const r = parseFloat(rate);
    if (!isNaN(k) && !isNaN(r) && k > 0 && r > 0) {
      setAmount((k * r).toFixed(2));
    }
  };

  const onKmChange = (val) => {
    setDistanceKm(val);
    calcOwnVehicleAmount(val, kmRate);
  };

  const onRateChange = (val) => {
    setKmRate(val);
    calcOwnVehicleAmount(distanceKm, val);
  };

  // ── Category selection: load km rate from policy if own vehicle ────────────
  const onCategorySelect = async (cat) => {
    setCategory(cat);
    if (cat === "ta_own" && !kmRate) {
      try {
        const policies = await listPolicies();
        const userPolicy = policies.find((p) => p.grade === user?.grade);
        if (userPolicy?.km_rate_own_vehicle) {
          setKmRate(String(userPolicy.km_rate_own_vehicle));
        }
      } catch (_) {}
    }
  };

  // ── Camera / gallery ────────────────────────────────────────────────────────
  const pickFromCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Camera permission required to scan bills");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: true });
    if (!result.canceled) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageName(`bill_${Date.now()}.jpg`);
      captureGps(); // Auto-capture GPS when camera is used
      await runOcr(asset.uri);
    }
  };

  const pickFromGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.85,
      allowsEditing: false,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageName(asset.fileName || `bill_${Date.now()}.jpg`);
      await runOcr(asset.uri);
    }
  };

  // ── OCR ─────────────────────────────────────────────────────────────────────
  const runOcr = async (uri) => {
    setScanning(true);
    setOcr(null);
    try {
      const result = await scanBill(claimId, uri, `bill_${Date.now()}.jpg`);
      setOcr(result);

      if (result.vendor_name) setVendorName(result.vendor_name);
      if (result.bill_number) setBillNumber(result.bill_number);
      if (result.bill_date)   setBillDate(result.bill_date);
      if (result.purpose)     setPurpose(result.purpose);
      if (result.from_location) setFromLocation(result.from_location);
      if (result.to_location)   setToLocation(result.to_location);

      // For non-own-vehicle categories, fill amount from OCR
      if (result.amount && category !== "ta_own") {
        setAmount(String(result.amount));
      }
      if (result.category) {
        const mapped = CATEGORIES.find((c) => c.value === result.category) ? result.category : category;
        onCategorySelect(mapped);
      }

      Alert.alert(
        "✅ Bill Scanned",
        `Extracted with ${Math.round((result.confidence || 0) * 100)}% confidence. Please verify.`,
      );
    } catch (_) {
      Alert.alert("Scan failed", "Could not read bill — please fill in the details manually.");
    } finally {
      setScanning(false);
    }
  };

  // ── Save ─────────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    const parsedAmount = parseFloat(amount);
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      Alert.alert("Validation", "Please enter a valid amount");
      return;
    }
    if (category === "ta_own" && (!distanceKm || parseFloat(distanceKm) <= 0)) {
      Alert.alert("Validation", "Please enter the distance (km) for own vehicle travel");
      return;
    }

    setSaving(true);
    try {
      await addBill(
        claimId,
        {
          vendor_name:     vendorName || null,
          bill_number:     billNumber || null,
          bill_date:       billDate || null,
          amount:          parsedAmount,
          category,
          purpose:         purpose || null,
          from_location:   fromLocation || null,
          to_location:     toLocation || null,
          distance_km:     distanceKm ? parseFloat(distanceKm) : null,
          km_rate_applied: category === "ta_own" && kmRate ? parseFloat(kmRate) : null,
          gps_lat:         gps?.lat || null,
          gps_lng:         gps?.lng || null,
          gps_accuracy:    gps?.accuracy || null,
          gps_address:     gps?.address || null,
          notes:           notes || null,
          run_ocr:         false,
        },
        imageUri,
        imageName,
      );
      Alert.alert("✅ Bill Saved", "Bill added to your claim.", [
        { text: "Add Another", onPress: () => navigation.replace("ScanBill", { claimId }) },
        { text: "Done", onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      Alert.alert("Error", e.response?.data?.detail || "Failed to save bill");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">

      {/* Image capture */}
      <View style={styles.imageSection}>
        {imageUri ? (
          <View>
            <Image source={{ uri: imageUri }} style={styles.previewImg} />
            {scanning && (
              <View style={styles.scanOverlay}>
                <MaterialCommunityIcons name="robot" size={36} color="#fff" />
                <Text style={styles.scanningText}>AI scanning bill…</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.placeholder}>
            <MaterialCommunityIcons name="receipt-text-outline" size={60} color="#ccc" />
            <Text style={styles.placeholderText}>Capture or pick a bill photo</Text>
          </View>
        )}

        <View style={styles.captureRow}>
          <TouchableOpacity style={styles.captureBtn} onPress={pickFromCamera}>
            <MaterialCommunityIcons name="camera" size={20} color="#fff" />
            <Text style={styles.captureBtnText}>Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.captureBtn, styles.galleryBtn]} onPress={pickFromGallery}>
            <MaterialCommunityIcons name="image" size={20} color={GREEN} />
            <Text style={[styles.captureBtnText, { color: GREEN }]}>Gallery</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* OCR badge */}
      {ocr && (
        <View style={styles.ocrBadge}>
          <MaterialCommunityIcons name="robot-outline" size={15} color={GREEN} />
          <Text style={styles.ocrText}>
            AI extracted · {Math.round((ocr.confidence || 0) * 100)}% confidence · {ocr.engine}
          </Text>
        </View>
      )}

      {/* GPS strip */}
      <View style={styles.gpsBanner}>
        {gps ? (
          <View style={styles.gpsRow}>
            <MaterialCommunityIcons name="map-marker-check" size={18} color={GREEN} />
            <Text style={styles.gpsText} numberOfLines={1}>{gps.address}</Text>
            <Text style={styles.gpsAcc}>±{Math.round(gps.accuracy || 0)}m</Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.gpsRow} onPress={captureGps} disabled={gpsLoading}>
            <MaterialCommunityIcons name="map-marker-radius" size={18} color={gpsLoading ? "#aaa" : "#1976d2"} />
            <Text style={[styles.gpsText, { color: gpsLoading ? "#aaa" : "#1976d2" }]}>
              {gpsLoading ? "Getting GPS location…" : "Tap to tag GPS location"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Form */}
      <View style={styles.form}>

        {/* Category selector */}
        <Text style={styles.label}>Expense Type *</Text>
        <View style={styles.catGrid}>
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c.value}
              style={[
                styles.catBtn,
                category === c.value && { backgroundColor: c.color || GREEN, borderColor: c.color || GREEN },
              ]}
              onPress={() => onCategorySelect(c.value)}
            >
              <MaterialCommunityIcons
                name={c.icon}
                size={22}
                color={category === c.value ? "#fff" : "#666"}
              />
              <Text style={[styles.catLabel, category === c.value && styles.catLabelSelected]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Own vehicle km fields */}
        {category === "ta_own" && (
          <View style={styles.ownVehicleBox}>
            <MaterialCommunityIcons name="information-outline" size={15} color="#1976d2" style={{ marginBottom: 6 }} />
            <Text style={styles.ownVehicleNote}>
              Amount is calculated automatically: Distance × ₹/km rate from policy
            </Text>
            <View style={styles.kmRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Distance (km) *</Text>
                <TextInput
                  style={styles.input}
                  value={distanceKm}
                  onChangeText={onKmChange}
                  placeholder="e.g., 45"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={styles.kmMult}>
                <Text style={{ color: "#aaa", fontSize: 20 }}>×</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>₹/km rate</Text>
                <TextInput
                  style={styles.input}
                  value={kmRate}
                  onChangeText={onRateChange}
                  placeholder="e.g., 8"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          </View>
        )}

        {/* Amount field — read-only for ta_own, editable otherwise */}
        <Text style={styles.label}>
          {category === "ta_own" ? "Calculated Amount (₹)" : "Amount (₹) *"}
        </Text>
        <TextInput
          style={[styles.input, category === "ta_own" && styles.inputReadOnly]}
          value={amount}
          onChangeText={setAmount}
          placeholder="0.00"
          keyboardType="decimal-pad"
          editable={category !== "ta_own"}
        />

        {/* Travel fields */}
        {(category === "ta_own" || category === "ta_hired") && (
          <>
            <Field label="From Location *" value={fromLocation} onChangeText={setFromLocation} placeholder="e.g., Office / Home" />
            <Field label="To Location *" value={toLocation} onChangeText={setToLocation} placeholder="e.g., Village / Farmer Name" />
          </>
        )}

        {/* Bill details — not needed for own vehicle */}
        {category !== "ta_own" && (
          <>
            <Field label="Vendor / Shop Name" value={vendorName} onChangeText={setVendorName} placeholder="e.g., Hotel Raj" />
            <Field label="Bill Number" value={billNumber} onChangeText={setBillNumber} placeholder="e.g., INV-001" />
            <Field label="Bill Date (YYYY-MM-DD)" value={billDate} onChangeText={setBillDate} placeholder="2024-03-01" keyboardType="numbers-and-punctuation" />
          </>
        )}

        {/* Date for own vehicle entry */}
        {category === "ta_own" && (
          <Field label="Travel Date (YYYY-MM-DD)" value={billDate} onChangeText={setBillDate} placeholder="2024-03-01" keyboardType="numbers-and-punctuation" />
        )}

        <Field label="Purpose / Remarks" value={purpose} onChangeText={setPurpose}
          placeholder={
            category === "farmer_meeting" ? "e.g., Kharif season awareness meeting" :
            category === "ta_own" || category === "ta_hired" ? "e.g., Field visit to Rampur village" :
            "e.g., Lunch during field visit"
          }
          multiline
        />
        <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Any additional info" multiline />

        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving || scanning}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <MaterialCommunityIcons name="content-save" size={22} color="#fff" />
              <Text style={styles.saveBtnText}>Save Bill</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType, multiline }) {
  return (
    <View style={styles.fieldWrapper}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && { height: 70, textAlignVertical: "top" }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        keyboardType={keyboardType || "default"}
        multiline={multiline}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  imageSection: { backgroundColor: "#fff", padding: 16, marginBottom: 6 },
  placeholder: {
    height: 160, backgroundColor: "#fafafa", borderRadius: 12, borderWidth: 2,
    borderColor: "#e0e0e0", borderStyle: "dashed", alignItems: "center", justifyContent: "center",
  },
  placeholderText: { color: "#bbb", marginTop: 8, fontSize: 13 },
  previewImg: { width: "100%", height: 210, borderRadius: 12, resizeMode: "cover" },
  scanOverlay: {
    ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 12, alignItems: "center", justifyContent: "center",
  },
  scanningText: { color: "#fff", marginTop: 10, fontWeight: "bold", fontSize: 15 },
  captureRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  captureBtn: {
    flex: 1, backgroundColor: GREEN, borderRadius: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, padding: 12,
  },
  galleryBtn: { backgroundColor: "#fff", borderWidth: 1.5, borderColor: GREEN },
  captureBtnText: { color: "#fff", fontWeight: "bold" },
  ocrBadge: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "#e8f5e9", marginHorizontal: 12, borderRadius: 8,
    padding: 8, marginBottom: 4,
  },
  ocrText: { color: GREEN, fontSize: 12, flex: 1 },
  gpsBanner: {
    backgroundColor: "#fff", marginHorizontal: 12, borderRadius: 10,
    padding: 10, marginBottom: 6, elevation: 1,
  },
  gpsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  gpsText: { flex: 1, fontSize: 12, color: "#444" },
  gpsAcc: { fontSize: 11, color: "#aaa" },
  form: { backgroundColor: "#fff", margin: 12, borderRadius: 12, padding: 16 },
  label: { fontSize: 12, fontWeight: "600", color: "#555", marginBottom: 4, marginTop: 8 },
  fieldWrapper: { marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: "#e0e0e0", borderRadius: 8, padding: 10,
    fontSize: 14, backgroundColor: "#fafafa",
  },
  inputReadOnly: { backgroundColor: "#e8f5e9", color: GREEN, fontWeight: "bold" },
  catGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  catBtn: {
    borderWidth: 1.5, borderColor: "#ddd", borderRadius: 10, padding: 10,
    alignItems: "center", width: "30%",
  },
  catLabel: { fontSize: 10, color: "#666", marginTop: 4, textAlign: "center" },
  catLabelSelected: { color: "#fff", fontWeight: "bold" },
  ownVehicleBox: {
    backgroundColor: "#e3f2fd", borderRadius: 10, padding: 12,
    marginBottom: 8, borderLeftWidth: 3, borderLeftColor: "#1976d2",
  },
  ownVehicleNote: { fontSize: 12, color: "#1565c0", marginBottom: 8 },
  kmRow: { flexDirection: "row", alignItems: "flex-end", gap: 4 },
  kmMult: { paddingBottom: 10, alignItems: "center", width: 24 },
  saveBtn: {
    backgroundColor: GREEN, borderRadius: 12, padding: 14, marginTop: 12,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  saveBtnText: { color: "#fff", fontWeight: "bold", fontSize: 15 },
});
