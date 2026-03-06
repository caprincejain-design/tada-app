import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";

const GREEN = "#2e7d32";

const ROLE_LABELS = {
  agronomist: { label: "Agronomist", icon: "leaf", color: GREEN },
  manager:    { label: "Manager",    icon: "account-tie", color: "#1976d2" },
  admin:      { label: "Admin",      icon: "shield-crown", color: "#7b1fa2" },
  finance:    { label: "Finance",    icon: "bank", color: "#f57c00" },
};

export default function ProfileScreen() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel" },
      { text: "Logout", style: "destructive", onPress: logout },
    ]);
  };

  const role = ROLE_LABELS[user?.role] || ROLE_LABELS.agronomist;

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {user?.name?.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
          </Text>
        </View>
        <Text style={styles.name}>{user?.name}</Text>
        <View style={[styles.roleBadge, { backgroundColor: role.color }]}>
          <MaterialCommunityIcons name={role.icon} size={14} color="#fff" />
          <Text style={styles.roleText}>{role.label}</Text>
        </View>
      </View>

      {/* Info */}
      <View style={styles.section}>
        <InfoRow icon="email" label="Email" value={user?.email} />
        <InfoRow icon="badge-account" label="Employee ID" value={user?.employee_id} />
        <InfoRow icon="office-building" label="Department" value={user?.department || "—"} />
        <InfoRow icon="star-outline" label="Grade" value={user?.grade || "—"} />
        <InfoRow icon="phone" label="Phone" value={user?.phone || "—"} />
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <MaterialCommunityIcons name="logout" size={20} color="#d32f2f" />
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>

      <Text style={styles.version}>TA/DA Tracker v1.0.0</Text>
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

function InfoRow({ icon, label, value }) {
  return (
    <View style={styles.infoRow}>
      <MaterialCommunityIcons name={icon} size={20} color="#888" style={styles.infoIcon} />
      <View>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: {
    backgroundColor: GREEN, alignItems: "center",
    paddingTop: 60, paddingBottom: 28,
  },
  avatarCircle: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.25)",
    alignItems: "center", justifyContent: "center", marginBottom: 12,
  },
  avatarText: { fontSize: 28, fontWeight: "bold", color: "#fff" },
  name: { fontSize: 20, fontWeight: "bold", color: "#fff" },
  roleBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8,
  },
  roleText: { color: "#fff", fontWeight: "bold", fontSize: 12 },
  section: { backgroundColor: "#fff", margin: 16, borderRadius: 12, padding: 4 },
  infoRow: {
    flexDirection: "row", alignItems: "center",
    padding: 14, borderBottomWidth: 1, borderBottomColor: "#f0f0f0",
  },
  infoIcon: { marginRight: 12 },
  infoLabel: { fontSize: 11, color: "#aaa" },
  infoValue: { fontSize: 14, color: "#333", fontWeight: "500", marginTop: 1 },
  logoutBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 8, margin: 16, backgroundColor: "#fff",
    borderRadius: 12, borderWidth: 1, borderColor: "#d32f2f", padding: 14,
  },
  logoutText: { color: "#d32f2f", fontWeight: "bold", fontSize: 15 },
  version: { textAlign: "center", color: "#bbb", fontSize: 12, marginTop: 4 },
});
