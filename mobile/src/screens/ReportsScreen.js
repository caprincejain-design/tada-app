import React, { useState, useCallback } from "react";
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, Linking,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { getSummary, getClaimsReport } from "../services/api";
import { API_BASE_URL } from "../services/api";
import { format } from "date-fns";

const GREEN = "#2e7d32";
const now = new Date();
const CAT_LABELS = {
  ta_own: "TA – Own Vehicle",
  ta_hired: "TA – Hired Vehicle",
  food: "Food / DA",
  hotel: "Hotel",
  farmer_meeting: "Farmer Meeting",
  other: "Other",
};
const MONTHS = ["","Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const STATUS_COLORS = {
  draft: "#9e9e9e", submitted: "#1976d2", under_review: "#f57c00",
  approved: "#388e3c", rejected: "#d32f2f", paid: "#7b1fa2",
};

export default function ReportsScreen() {
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [summary, setSummary] = useState(null);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const params = { year: selectedYear };
      if (selectedMonth) params.month = selectedMonth;

      const [s, r] = await Promise.all([getSummary(params), getClaimsReport(params)]);
      setSummary(s);
      setClaims(r.claims || []);
    } catch (e) {
      Alert.alert("Error", "Failed to load report");
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchReport(); }, [selectedMonth, selectedYear]));

  const downloadExcel = async () => {
    const params = [`year=${selectedYear}`, selectedMonth ? `month=${selectedMonth}` : ""].filter(Boolean).join("&");
    const url = `${API_BASE_URL}/api/reports/export/excel?${params}`;
    try {
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert("Error", "Could not open download URL");
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.headerBar}>
        <Text style={styles.headerTitle}>Reports</Text>
        <TouchableOpacity onPress={downloadExcel} style={styles.excelBtn}>
          <MaterialCommunityIcons name="microsoft-excel" size={18} color="#fff" />
          <Text style={styles.excelText}>Export</Text>
        </TouchableOpacity>
      </View>

      {/* Filters */}
      <View style={styles.filters}>
        {/* Year */}
        <View style={styles.filterRow}>
          {[now.getFullYear() - 1, now.getFullYear()].map((y) => (
            <TouchableOpacity
              key={y}
              style={[styles.filterChip, selectedYear === y && styles.filterChipActive]}
              onPress={() => setSelectedYear(y)}
            >
              <Text style={[styles.filterChipText, selectedYear === y && styles.filterChipTextActive]}>{y}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Month */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.monthScroll}>
          <TouchableOpacity
            style={[styles.monthChip, selectedMonth === null && styles.filterChipActive]}
            onPress={() => setSelectedMonth(null)}
          >
            <Text style={[styles.filterChipText, selectedMonth === null && styles.filterChipTextActive]}>All</Text>
          </TouchableOpacity>
          {MONTHS.slice(1).map((m, i) => (
            <TouchableOpacity
              key={m}
              style={[styles.monthChip, selectedMonth === i + 1 && styles.filterChipActive]}
              onPress={() => setSelectedMonth(i + 1)}
            >
              <Text style={[styles.filterChipText, selectedMonth === i + 1 && styles.filterChipTextActive]}>{m}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 40 }} />
      ) : (
        <>
          {/* Summary */}
          {summary && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Summary</Text>
              <View style={styles.summaryGrid}>
                <SummaryTile label="Total Claims" value={summary.total_claims} icon="file-document-multiple" color="#1976d2" />
                <SummaryTile label="Total Amount" value={`₹${summary.total_amount?.toLocaleString("en-IN")}`} icon="currency-inr" color="#f57c00" />
                <SummaryTile label="Approved" value={`₹${summary.approved_amount?.toLocaleString("en-IN")}`} icon="check-circle" color={GREEN} />
                <SummaryTile label="Pending" value={`₹${summary.pending_amount?.toLocaleString("en-IN")}`} icon="clock" color="#9e9e9e" />
              </View>

              {/* Status breakdown */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Status Breakdown</Text>
                {Object.entries(summary.status_breakdown || {}).map(([status, count]) => (
                  <View key={status} style={styles.breakdownRow}>
                    <View style={[styles.statusDot, { backgroundColor: STATUS_COLORS[status] }]} />
                    <Text style={styles.breakdownLabel}>{status.replace("_", " ").toUpperCase()}</Text>
                    <Text style={styles.breakdownCount}>{count} claims</Text>
                  </View>
                ))}
              </View>

              {/* Category totals */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Category Totals</Text>
                {Object.entries(summary.category_totals || {}).filter(([, v]) => v > 0).map(([cat, amt]) => (
                  <View key={cat} style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>{CAT_LABELS[cat] || cat.toUpperCase()}</Text>
                    <Text style={[styles.breakdownCount, { fontWeight: "bold" }]}>₹{amt.toLocaleString("en-IN")}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Claims table */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Claims ({claims.length})</Text>
            {claims.map((c) => (
              <View key={c.id} style={styles.claimRow}>
                <View style={styles.claimInfo}>
                  <Text style={styles.claimName}>{c.agronomist_name}</Text>
                  <Text style={styles.claimMeta}>{c.employee_id} · {MONTHS[c.month]} {c.year}</Text>
                </View>
                <View style={styles.claimRight}>
                  <Text style={styles.claimAmt}>₹{c.total_amount.toLocaleString("en-IN")}</Text>
                  <View style={[styles.claimStatus, { backgroundColor: STATUS_COLORS[c.status] }]}>
                    <Text style={styles.claimStatusText}>{c.status}</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

function SummaryTile({ label, value, icon, color }) {
  return (
    <View style={[styles.tile, { borderTopColor: color }]}>
      <MaterialCommunityIcons name={icon} size={24} color={color} />
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  headerBar: {
    backgroundColor: GREEN, flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", padding: 16, paddingTop: 52,
  },
  headerTitle: { color: "#fff", fontSize: 20, fontWeight: "bold" },
  excelBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "#1b5e20", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6,
  },
  excelText: { color: "#fff", fontWeight: "bold", fontSize: 12 },
  filters: { backgroundColor: "#fff", padding: 12, marginBottom: 8 },
  filterRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  monthScroll: { flexGrow: 0 },
  filterChip: {
    borderWidth: 1, borderColor: "#ddd", borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 5,
  },
  monthChip: {
    borderWidth: 1, borderColor: "#ddd", borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 5, marginRight: 6,
  },
  filterChipActive: { backgroundColor: GREEN, borderColor: GREEN },
  filterChipText: { color: "#666", fontSize: 13 },
  filterChipTextActive: { color: "#fff", fontWeight: "bold" },
  section: { marginHorizontal: 12, marginBottom: 12 },
  sectionTitle: { fontSize: 15, fontWeight: "bold", color: "#333", marginBottom: 8 },
  summaryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 10 },
  tile: {
    backgroundColor: "#fff", borderRadius: 10, padding: 12,
    width: "47%", borderTopWidth: 3, elevation: 1,
  },
  tileValue: { fontSize: 16, fontWeight: "bold", color: "#222", marginTop: 6 },
  tileLabel: { fontSize: 11, color: "#777", marginTop: 2 },
  card: { backgroundColor: "#fff", borderRadius: 10, padding: 14, marginBottom: 10, elevation: 1 },
  cardTitle: { fontWeight: "bold", color: "#555", fontSize: 13, marginBottom: 8 },
  breakdownRow: {
    flexDirection: "row", alignItems: "center", paddingVertical: 4,
    borderBottomWidth: 1, borderBottomColor: "#f0f0f0",
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  breakdownLabel: { flex: 1, color: "#555", fontSize: 12 },
  breakdownCount: { color: "#333", fontSize: 12 },
  claimRow: {
    backgroundColor: "#fff", borderRadius: 8, padding: 12,
    flexDirection: "row", justifyContent: "space-between", marginBottom: 6, elevation: 1,
  },
  claimInfo: { flex: 1 },
  claimName: { fontWeight: "600", color: "#333", fontSize: 13 },
  claimMeta: { color: "#999", fontSize: 11, marginTop: 2 },
  claimRight: { alignItems: "flex-end" },
  claimAmt: { fontWeight: "bold", color: "#333", fontSize: 14 },
  claimStatus: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginTop: 3 },
  claimStatusText: { color: "#fff", fontSize: 9, fontWeight: "bold" },
});
