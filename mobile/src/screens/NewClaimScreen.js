import React, { useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, ScrollView,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { createClaim } from "../services/api";

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

const now = new Date();

export default function NewClaimScreen({ navigation }) {
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [loading, setLoading] = useState(false);

  const years = [now.getFullYear() - 1, now.getFullYear()];

  const handleCreate = async () => {
    setLoading(true);
    try {
      const claim = await createClaim(selectedMonth, selectedYear);
      Alert.alert("✅ Claim Created", `Claim for ${MONTHS[selectedMonth - 1]} ${selectedYear} created successfully!`, [
        {
          text: "Add Bills Now",
          onPress: () => navigation.replace("ClaimDetail", { claimId: claim.id }),
        },
      ]);
    } catch (err) {
      const msg = err.response?.data?.detail || "Failed to create claim";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="file-plus" size={48} color="#2e7d32" />
        <Text style={styles.title}>New Monthly Claim</Text>
        <Text style={styles.subtitle}>Select the month and year for this TA/DA claim</Text>
      </View>

      {/* Year selector */}
      <View style={styles.section}>
        <Text style={styles.label}>Year</Text>
        <View style={styles.optionRow}>
          {years.map((y) => (
            <TouchableOpacity
              key={y}
              style={[styles.option, selectedYear === y && styles.optionSelected]}
              onPress={() => setSelectedYear(y)}
            >
              <Text style={[styles.optionText, selectedYear === y && styles.optionTextSelected]}>
                {y}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Month selector */}
      <View style={styles.section}>
        <Text style={styles.label}>Month</Text>
        <View style={styles.monthGrid}>
          {MONTHS.map((m, i) => (
            <TouchableOpacity
              key={m}
              style={[styles.monthBtn, selectedMonth === i + 1 && styles.monthBtnSelected]}
              onPress={() => setSelectedMonth(i + 1)}
            >
              <Text style={[styles.monthText, selectedMonth === i + 1 && styles.monthTextSelected]}>
                {m.slice(0, 3)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Summary */}
      <View style={styles.summaryBox}>
        <Text style={styles.summaryText}>
          Creating claim for:{" "}
          <Text style={styles.summaryHighlight}>
            {MONTHS[selectedMonth - 1]} {selectedYear}
          </Text>
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.createBtn, loading && { opacity: 0.6 }]}
        onPress={handleCreate}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <MaterialCommunityIcons name="check" size={22} color="#fff" />
            <Text style={styles.createBtnText}>Create Claim</Text>
          </>
        )}
      </TouchableOpacity>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  header: { alignItems: "center", padding: 28, backgroundColor: "#fff", marginBottom: 12 },
  title: { fontSize: 22, fontWeight: "bold", color: "#222", marginTop: 10 },
  subtitle: { color: "#888", textAlign: "center", fontSize: 13, marginTop: 4 },
  section: { backgroundColor: "#fff", marginHorizontal: 16, marginBottom: 12, borderRadius: 12, padding: 16 },
  label: { fontSize: 13, fontWeight: "bold", color: "#666", marginBottom: 10 },
  optionRow: { flexDirection: "row", gap: 12 },
  option: {
    flex: 1, borderRadius: 10, borderWidth: 2, borderColor: "#ddd",
    padding: 12, alignItems: "center",
  },
  optionSelected: { borderColor: "#2e7d32", backgroundColor: "#e8f5e9" },
  optionText: { fontSize: 16, fontWeight: "bold", color: "#666" },
  optionTextSelected: { color: "#2e7d32" },
  monthGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  monthBtn: {
    width: "22%", borderRadius: 8, borderWidth: 1, borderColor: "#ddd",
    padding: 10, alignItems: "center",
  },
  monthBtnSelected: { borderColor: "#2e7d32", backgroundColor: "#e8f5e9" },
  monthText: { fontSize: 13, color: "#555" },
  monthTextSelected: { color: "#2e7d32", fontWeight: "bold" },
  summaryBox: {
    backgroundColor: "#fff3e0", marginHorizontal: 16, borderRadius: 10, padding: 14, marginBottom: 16,
  },
  summaryText: { textAlign: "center", fontSize: 14, color: "#555" },
  summaryHighlight: { fontWeight: "bold", color: "#e65100" },
  createBtn: {
    backgroundColor: "#2e7d32", marginHorizontal: 16, borderRadius: 12, padding: 16,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  createBtnText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
