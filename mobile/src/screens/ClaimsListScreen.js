import React, { useState, useCallback } from "react";
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { listClaims } from "../services/api";
import { format } from "date-fns";

const STATUS_CONFIG = {
  draft:        { color: "#9e9e9e", icon: "pencil-outline",   label: "Draft" },
  submitted:    { color: "#1976d2", icon: "send-outline",      label: "Submitted" },
  under_review: { color: "#f57c00", icon: "eye-outline",       label: "Under Review" },
  approved:     { color: "#388e3c", icon: "check-circle",      label: "Approved" },
  rejected:     { color: "#d32f2f", icon: "close-circle",      label: "Rejected" },
  paid:         { color: "#7b1fa2", icon: "bank-check",        label: "Paid" },
};

export default function ClaimsListScreen({ navigation }) {
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchClaims = async () => {
    try {
      const data = await listClaims();
      setClaims(data);
    } catch (e) {
      Alert.alert("Error", "Failed to load claims");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchClaims(); }, []));

  const onRefresh = () => { setRefreshing(true); fetchClaims(); };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2e7d32" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={claims}
        keyExtractor={(item) => String(item.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2e7d32" />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="file-plus-outline" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No claims yet</Text>
            <Text style={styles.emptySubText}>Tap the button below to create your first claim</Text>
          </View>
        }
        renderItem={({ item }) => {
          const sc = STATUS_CONFIG[item.status] || STATUS_CONFIG.draft;
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate("ClaimDetail", { claimId: item.id })}
            >
              <View style={styles.cardLeft}>
                <MaterialCommunityIcons name={sc.icon} size={32} color={sc.color} />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.monthText}>
                  {format(new Date(item.year, item.month - 1), "MMMM yyyy")}
                </Text>
                <View style={[styles.statusBadge, { backgroundColor: sc.color }]}>
                  <Text style={styles.statusText}>{sc.label}</Text>
                </View>
              </View>
              <View style={styles.cardRight}>
                <Text style={styles.amtLabel}>Total</Text>
                <Text style={styles.amtValue}>
                  ₹{item.total_amount.toLocaleString("en-IN")}
                </Text>
                <Text style={styles.billCount}>
                  {item.bill_items?.length || 0} bills
                </Text>
                {item.policy_check && !item.policy_check.within_policy && (
                  <MaterialCommunityIcons name="alert-circle" size={16} color="#d32f2f" />
                )}
              </View>
            </TouchableOpacity>
          );
        }}
        contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate("NewClaim")}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  empty: { alignItems: "center", marginTop: 80, padding: 24 },
  emptyText: { fontSize: 18, fontWeight: "bold", color: "#999", marginTop: 16 },
  emptySubText: { color: "#bbb", textAlign: "center", marginTop: 6, fontSize: 13 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  cardLeft: { marginRight: 12 },
  cardBody: { flex: 1 },
  monthText: { fontSize: 15, fontWeight: "bold", color: "#222", marginBottom: 6 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, alignSelf: "flex-start" },
  statusText: { color: "#fff", fontSize: 11, fontWeight: "bold" },
  cardRight: { alignItems: "flex-end" },
  amtLabel: { fontSize: 10, color: "#999" },
  amtValue: { fontSize: 16, fontWeight: "bold", color: "#333" },
  billCount: { fontSize: 11, color: "#999", marginTop: 2 },
  fab: {
    position: "absolute",
    bottom: 24,
    right: 20,
    backgroundColor: "#2e7d32",
    borderRadius: 28,
    width: 56,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    elevation: 6,
  },
});
