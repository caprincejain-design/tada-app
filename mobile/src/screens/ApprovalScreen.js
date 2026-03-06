import React, { useState, useCallback } from "react";
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { listClaims } from "../services/api";
import { format } from "date-fns";

const GREEN = "#2e7d32";

export default function ApprovalScreen({ navigation }) {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPending = async () => {
    try {
      const data = await listClaims({ status: "submitted" });
      const underReview = await listClaims({ status: "under_review" });
      setClaims([...data, ...underReview].sort(
        (a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0)
      ));
    } catch (e) {
      Alert.alert("Error", "Failed to load pending claims");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchPending(); }, []));

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={GREEN} /></View>;

  return (
    <View style={styles.container}>
      <View style={styles.headerBar}>
        <Text style={styles.headerTitle}>Pending Approvals</Text>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{claims.length}</Text>
        </View>
      </View>

      <FlatList
        data={claims}
        keyExtractor={(item) => String(item.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchPending(); }} tintColor={GREEN} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="check-all" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No pending approvals</Text>
            <Text style={styles.emptySubText}>All claims have been reviewed</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => navigation.navigate("ClaimDetail", { claimId: item.id })}
          >
            <View style={styles.cardTop}>
              <View>
                <Text style={styles.agronomistName}>{item.agronomist?.name}</Text>
                <Text style={styles.empId}>{item.agronomist?.employee_id} · {item.agronomist?.department}</Text>
              </View>
              <View style={[styles.statusBadge, item.status === "under_review" && styles.reviewBadge]}>
                <Text style={styles.statusText}>
                  {item.status === "under_review" ? "REVIEW" : "PENDING"}
                </Text>
              </View>
            </View>

            <View style={styles.cardMid}>
              <Text style={styles.monthText}>
                {format(new Date(item.year, item.month - 1), "MMMM yyyy")}
              </Text>
              <Text style={styles.amtText}>₹{item.total_amount.toLocaleString("en-IN")}</Text>
            </View>

            <View style={styles.cardBottom}>
              <Text style={styles.metaText}>
                {item.bill_items?.length || 0} bills
              </Text>
              {item.submitted_at && (
                <Text style={styles.metaText}>
                  Submitted: {format(new Date(item.submitted_at), "dd MMM yyyy")}
                </Text>
              )}
              {item.policy_check && !item.policy_check.within_policy && (
                <View style={styles.flagRow}>
                  <MaterialCommunityIcons name="alert-circle" size={14} color="#d32f2f" />
                  <Text style={styles.flagText}>Policy violations</Text>
                </View>
              )}
            </View>

            <MaterialCommunityIcons name="chevron-right" size={20} color="#ccc" style={styles.chevron} />
          </TouchableOpacity>
        )}
        contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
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
  countBadge: {
    backgroundColor: "#fff", borderRadius: 12, width: 28, height: 28,
    alignItems: "center", justifyContent: "center",
  },
  countText: { color: GREEN, fontWeight: "bold", fontSize: 14 },
  empty: { alignItems: "center", marginTop: 80, padding: 24 },
  emptyText: { fontSize: 18, fontWeight: "bold", color: "#999", marginTop: 16 },
  emptySubText: { color: "#bbb", marginTop: 6, fontSize: 13 },
  card: {
    backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 10,
    elevation: 2, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 4,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  agronomistName: { fontWeight: "bold", color: "#222", fontSize: 15 },
  empId: { color: "#888", fontSize: 12, marginTop: 2 },
  statusBadge: {
    backgroundColor: "#1976d2", borderRadius: 6,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  reviewBadge: { backgroundColor: "#f57c00" },
  statusText: { color: "#fff", fontSize: 10, fontWeight: "bold" },
  cardMid: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  monthText: { fontSize: 15, color: "#333", fontWeight: "600" },
  amtText: { fontSize: 17, fontWeight: "bold", color: "#333" },
  cardBottom: { flexDirection: "row", gap: 12, alignItems: "center", flexWrap: "wrap" },
  metaText: { color: "#999", fontSize: 11 },
  flagRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  flagText: { color: "#d32f2f", fontSize: 11, fontWeight: "bold" },
  chevron: { position: "absolute", right: 12, top: "50%" },
});
