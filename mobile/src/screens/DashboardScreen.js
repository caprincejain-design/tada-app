import React, { useEffect, useState, useCallback } from "react";
import {
  View, Text, ScrollView, StyleSheet, RefreshControl,
  TouchableOpacity, ActivityIndicator,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth, isManager, isAdmin } from "../context/AuthContext";
import { getSummary, listClaims } from "../services/api";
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

const STATUS_COLORS = {
  draft: "#9e9e9e",
  submitted: "#1976d2",
  under_review: "#f57c00",
  approved: "#388e3c",
  rejected: "#d32f2f",
  paid: "#7b1fa2",
};

export default function DashboardScreen({ navigation }) {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [recentClaims, setRecentClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    try {
      const [s, claims] = await Promise.all([
        getSummary({ year: now.getFullYear() }),
        listClaims({ year: now.getFullYear() }),
      ]);
      setSummary(s);
      setRecentClaims(claims.slice(0, 5));
    } catch (e) {
      console.error("Dashboard error", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));

  const onRefresh = () => { setRefreshing(true); fetchData(); };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={GREEN} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={GREEN} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, {user?.name?.split(" ")[0]} 👋</Text>
          <Text style={styles.subGreeting}>{format(now, "MMMM yyyy")}</Text>
        </View>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{user?.role?.toUpperCase()}</Text>
        </View>
      </View>

      {/* Quick Action */}
      <TouchableOpacity
        style={styles.scanBtn}
        onPress={() => navigation.navigate("Claims", { screen: "NewClaim" })}
      >
        <MaterialCommunityIcons name="plus-circle" size={28} color="#fff" />
        <Text style={styles.scanBtnText}>New Monthly Claim</Text>
      </TouchableOpacity>

      {/* Summary Cards */}
      {summary && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Year Summary ({now.getFullYear()})</Text>
          <View style={styles.cardRow}>
            <SummaryCard
              label="Total Claims"
              value={summary.total_claims}
              icon="file-document-multiple"
              color="#1976d2"
            />
            <SummaryCard
              label="Total Amount"
              value={`₹${summary.total_amount?.toLocaleString("en-IN")}`}
              icon="currency-inr"
              color="#f57c00"
            />
          </View>
          <View style={styles.cardRow}>
            <SummaryCard
              label="Approved"
              value={`₹${summary.approved_amount?.toLocaleString("en-IN")}`}
              icon="check-circle"
              color={GREEN}
            />
            <SummaryCard
              label="Pending"
              value={`₹${summary.pending_amount?.toLocaleString("en-IN")}`}
              icon="clock-outline"
              color="#9e9e9e"
            />
          </View>

          {/* Category Breakdown */}
          <View style={styles.categoryBox}>
            <Text style={styles.categoryTitle}>Category Breakdown</Text>
            {Object.entries(summary.category_totals || {}).filter(([, v]) => v > 0).map(([cat, amt]) => (
              <View key={cat} style={styles.categoryRow}>
                <Text style={styles.categoryLabel}>{CAT_LABELS[cat] || cat.toUpperCase()}</Text>
                <Text style={styles.categoryAmt}>₹{amt.toLocaleString("en-IN")}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Recent Claims */}
      {recentClaims.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Claims</Text>
            <TouchableOpacity onPress={() => navigation.navigate("Claims")}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          {recentClaims.map((claim) => (
            <TouchableOpacity
              key={claim.id}
              style={styles.claimRow}
              onPress={() =>
                navigation.navigate("Claims", {
                  screen: "ClaimDetail",
                  params: { claimId: claim.id },
                })
              }
            >
              <View>
                <Text style={styles.claimMonth}>
                  {format(new Date(claim.year, claim.month - 1), "MMMM yyyy")}
                </Text>
                <Text style={styles.claimAmt}>
                  ₹{claim.total_amount.toLocaleString("en-IN")}
                </Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[claim.status] }]}>
                <Text style={styles.statusText}>{claim.status.toUpperCase()}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

function SummaryCard({ label, value, icon, color }) {
  return (
    <View style={[styles.summaryCard, { borderLeftColor: color }]}>
      <MaterialCommunityIcons name={icon} size={28} color={color} />
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    backgroundColor: GREEN,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingTop: 52,
  },
  greeting: { fontSize: 22, fontWeight: "bold", color: "#fff" },
  subGreeting: { fontSize: 13, color: "#c8e6c9", marginTop: 2 },
  roleBadge: {
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roleText: { color: "#fff", fontSize: 11, fontWeight: "bold" },
  scanBtn: {
    backgroundColor: "#1b5e20",
    margin: 16,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 16,
  },
  scanBtnText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
  section: { marginHorizontal: 16, marginBottom: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 16, fontWeight: "bold", color: "#333", marginBottom: 10 },
  viewAll: { color: GREEN, fontSize: 13, fontWeight: "600" },
  cardRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  summaryCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 4,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  summaryValue: { fontSize: 18, fontWeight: "bold", color: "#222", marginTop: 6 },
  summaryLabel: { fontSize: 11, color: "#777", marginTop: 2 },
  categoryBox: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    elevation: 2,
  },
  categoryTitle: { fontSize: 13, fontWeight: "bold", color: "#555", marginBottom: 8 },
  categoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  categoryLabel: { color: "#666", fontSize: 13 },
  categoryAmt: { color: "#333", fontWeight: "600", fontSize: 13 },
  claimRow: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    elevation: 1,
  },
  claimMonth: { fontWeight: "600", color: "#333", fontSize: 14 },
  claimAmt: { color: "#555", fontSize: 13, marginTop: 2 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { color: "#fff", fontSize: 10, fontWeight: "bold" },
});
