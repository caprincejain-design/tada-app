import React, { useState, useCallback } from "react";
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity, Alert,
  Modal, TextInput, ScrollView, ActivityIndicator,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { listPolicies, createPolicy, updatePolicy, deletePolicy } from "../services/api";

const GREEN = "#2e7d32";

const DEFAULT_FORM = {
  grade: "",
  km_rate_own_vehicle: "",   // ₹ per km — own vehicle TA
  ta_per_trip_limit: "",     // max TA per trip (hired)
  da_daily_limit: "",        // daily food / DA ceiling
  hotel_limit: "",           // hotel per night
  farmer_meeting_limit: "",  // per farmer meeting
  monthly_total_cap: "",
  effective_from: "", effective_to: "", notes: "",
};

export default function PolicyScreen() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  const fetchPolicies = async () => {
    try {
      const data = await listPolicies();
      setPolicies(data);
    } catch (e) {
      Alert.alert("Error", "Failed to load policies");
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchPolicies(); }, []));

  const openNew = () => {
    setForm(DEFAULT_FORM);
    setEditingPolicy(null);
    setModalVisible(true);
  };

  const openEdit = (policy) => {
    setForm({
      grade: policy.grade,
      km_rate_own_vehicle:  String(policy.km_rate_own_vehicle || 0),
      ta_per_trip_limit:    String(policy.ta_per_trip_limit || 0),
      da_daily_limit:       String(policy.da_daily_limit || 0),
      hotel_limit:          String(policy.hotel_limit || 0),
      farmer_meeting_limit: String(policy.farmer_meeting_limit || 0),
      monthly_total_cap:    String(policy.monthly_total_cap || 0),
      effective_from: policy.effective_from || "",
      effective_to:   policy.effective_to || "",
      notes:          policy.notes || "",
    });
    setEditingPolicy(policy);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!form.grade) { Alert.alert("Validation", "Grade is required"); return; }
    setSaving(true);
    try {
      const payload = {
        grade:                form.grade,
        km_rate_own_vehicle:  parseFloat(form.km_rate_own_vehicle) || 0,
        ta_per_trip_limit:    parseFloat(form.ta_per_trip_limit) || 0,
        da_daily_limit:       parseFloat(form.da_daily_limit) || 0,
        hotel_limit:          parseFloat(form.hotel_limit) || 0,
        farmer_meeting_limit: parseFloat(form.farmer_meeting_limit) || 0,
        monthly_total_cap:    parseFloat(form.monthly_total_cap) || 0,
        effective_from: form.effective_from || null,
        effective_to: form.effective_to || null,
        notes: form.notes || null,
      };
      if (editingPolicy) {
        await updatePolicy(editingPolicy.id, payload);
      } else {
        await createPolicy(payload);
      }
      setModalVisible(false);
      fetchPolicies();
    } catch (e) {
      Alert.alert("Error", e.response?.data?.detail || "Failed to save policy");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (policy) => {
    Alert.alert("Delete Policy", `Delete policy for ${policy.grade}?`, [
      { text: "Cancel" },
      {
        text: "Delete", style: "destructive",
        onPress: async () => {
          try {
            await deletePolicy(policy.id);
            fetchPolicies();
          } catch (e) {
            Alert.alert("Error", "Failed to delete policy");
          }
        },
      },
    ]);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={GREEN} /></View>;

  return (
    <View style={styles.container}>
      <View style={styles.headerBar}>
        <Text style={styles.headerTitle}>Policy Limits</Text>
        <TouchableOpacity onPress={openNew} style={styles.addBtn}>
          <MaterialCommunityIcons name="plus" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={policies}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="shield-plus" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No policies yet</Text>
            <TouchableOpacity style={styles.emptyBtn} onPress={openNew}>
              <Text style={styles.emptyBtnText}>Add First Policy</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.gradeBadge}>
                <Text style={styles.gradeText}>{item.grade}</Text>
              </View>
              <View style={styles.cardActions}>
                <TouchableOpacity onPress={() => openEdit(item)} style={styles.iconBtn}>
                  <MaterialCommunityIcons name="pencil" size={20} color="#1976d2" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(item)} style={styles.iconBtn}>
                  <MaterialCommunityIcons name="trash-can-outline" size={20} color="#d32f2f" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.limitsGrid}>
              <LimitItem label="TA own (₹/km)" value={item.km_rate_own_vehicle} unit="/km" />
              <LimitItem label="TA hired/trip"  value={item.ta_per_trip_limit} />
              <LimitItem label="Food/DA day"    value={item.da_daily_limit} />
              <LimitItem label="Hotel/night"    value={item.hotel_limit} />
              <LimitItem label="Farmer meeting" value={item.farmer_meeting_limit} />
              <LimitItem label="Monthly cap"    value={item.monthly_total_cap} />
            </View>

            {item.notes && <Text style={styles.notes}>{item.notes}</Text>}
            {(item.effective_from || item.effective_to) && (
              <Text style={styles.validity}>
                Valid: {item.effective_from || "—"} to {item.effective_to || "—"}
              </Text>
            )}
          </View>
        )}
        contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
      />

      {/* Add/Edit Modal */}
      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modal} keyboardShouldPersistTaps="handled">
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{editingPolicy ? "Edit Policy" : "New Policy Limit"}</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <MaterialCommunityIcons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>

          <FormField label="Grade / Designation *" value={form.grade} onChangeText={(v) => setForm({ ...form, grade: v })} placeholder="e.g., Grade-A, Senior Agronomist" />

          <Text style={styles.sectionHeader}>🚗 Travel Allowance (TA)</Text>
          <FormField label="Own Vehicle — Rate (₹ per km)" value={form.km_rate_own_vehicle} onChangeText={(v) => setForm({ ...form, km_rate_own_vehicle: v })} placeholder="e.g., 8" keyboardType="decimal-pad" />
          <FormField label="Hired / Public Vehicle — Per Trip Limit (₹)" value={form.ta_per_trip_limit} onChangeText={(v) => setForm({ ...form, ta_per_trip_limit: v })} placeholder="e.g., 2000" keyboardType="decimal-pad" />

          <Text style={styles.sectionHeader}>🍽 Daily Allowance (DA)</Text>
          <FormField label="Food / DA Per Day Limit (₹)" value={form.da_daily_limit} onChangeText={(v) => setForm({ ...form, da_daily_limit: v })} placeholder="e.g., 500" keyboardType="decimal-pad" />

          <Text style={styles.sectionHeader}>🏨 Accommodation</Text>
          <FormField label="Hotel Per Night Limit (₹)" value={form.hotel_limit} onChangeText={(v) => setForm({ ...form, hotel_limit: v })} placeholder="e.g., 1500" keyboardType="decimal-pad" />

          <Text style={styles.sectionHeader}>👨‍🌾 Farmer Meeting</Text>
          <FormField label="Per Farmer Meeting Limit (₹)" value={form.farmer_meeting_limit} onChangeText={(v) => setForm({ ...form, farmer_meeting_limit: v })} placeholder="e.g., 3000" keyboardType="decimal-pad" />

          <Text style={styles.sectionHeader}>📅 Monthly Cap</Text>
          <FormField label="Monthly Total Cap (₹)" value={form.monthly_total_cap} onChangeText={(v) => setForm({ ...form, monthly_total_cap: v })} placeholder="e.g., 15000" keyboardType="decimal-pad" />
          <FormField label="Effective From (YYYY-MM-DD)" value={form.effective_from} onChangeText={(v) => setForm({ ...form, effective_from: v })} placeholder="2024-01-01" />
          <FormField label="Effective To (YYYY-MM-DD)" value={form.effective_to} onChangeText={(v) => setForm({ ...form, effective_to: v })} placeholder="2024-12-31" />
          <FormField label="Notes" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} placeholder="Optional notes" multiline />

          <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save Policy</Text>}
          </TouchableOpacity>
          <View style={{ height: 40 }} />
        </ScrollView>
      </Modal>
    </View>
  );
}

function LimitItem({ label, value, unit }) {
  return (
    <View style={styles.limitItem}>
      <Text style={styles.limitLabel}>{label}</Text>
      <Text style={styles.limitValue}>
        {unit === "/km" ? `₹${value || 0}/km` : `₹${(value || 0).toLocaleString("en-IN")}`}
      </Text>
    </View>
  );
}

function FormField({ label, value, onChangeText, placeholder, keyboardType, multiline }) {
  return (
    <View style={styles.formField}>
      <Text style={styles.formLabel}>{label}</Text>
      <TextInput
        style={[styles.formInput, multiline && { height: 70, textAlignVertical: "top" }]}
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
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  headerBar: {
    backgroundColor: GREEN, flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", padding: 16, paddingTop: 52,
  },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  addBtn: {
    backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 8,
    padding: 6,
  },
  empty: { alignItems: "center", marginTop: 80 },
  emptyText: { fontSize: 16, color: "#999", marginTop: 12 },
  emptyBtn: { backgroundColor: GREEN, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10, marginTop: 16 },
  emptyBtnText: { color: "#fff", fontWeight: "bold" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 10 },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  gradeBadge: { backgroundColor: "#e8f5e9", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 },
  gradeText: { color: GREEN, fontWeight: "bold", fontSize: 15 },
  cardActions: { flexDirection: "row", gap: 8 },
  iconBtn: { padding: 4 },
  limitsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  limitItem: { width: "30%", backgroundColor: "#f8f8f8", borderRadius: 8, padding: 8 },
  limitLabel: { fontSize: 10, color: "#888" },
  limitValue: { fontSize: 13, fontWeight: "bold", color: "#333", marginTop: 2 },
  notes: { color: "#888", fontSize: 12, marginTop: 8 },
  validity: { color: "#aaa", fontSize: 11, marginTop: 4 },
  modal: { flex: 1, backgroundColor: "#f5f5f5", padding: 16 },
  modalHeader: {
    flexDirection: "row", justifyContent: "space-between",
    alignItems: "center", paddingTop: 20, marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: "bold", color: "#333" },
  sectionHeader: {
    fontSize: 13, fontWeight: "bold", color: "#555",
    marginTop: 16, marginBottom: 4, paddingBottom: 4,
    borderBottomWidth: 1, borderBottomColor: "#eee",
  },
  formField: { marginBottom: 12 },
  formLabel: { fontSize: 12, fontWeight: "600", color: "#555", marginBottom: 4 },
  formInput: {
    borderWidth: 1, borderColor: "#ddd", borderRadius: 8, padding: 10,
    fontSize: 14, backgroundColor: "#fff",
  },
  saveBtn: {
    backgroundColor: GREEN, borderRadius: 12, padding: 14,
    alignItems: "center", marginTop: 8,
  },
  saveBtnText: { color: "#fff", fontWeight: "bold", fontSize: 15 },
});
