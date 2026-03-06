import React, { useState, useCallback } from "react";
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, RefreshControl,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { getClaim, submitClaim, recallClaim, claimAction, deleteBill } from "../services/api";
import { useAuth, isManager, isFinance } from "../context/AuthContext";
import { format } from "date-fns";

const GREEN = "#2e7d32";
const MONTHS = ["","January","February","March","April","May","June","July","August","September","October","November","December"];
const CAT_ICONS = {
  ta_own: "car", ta_hired: "bus", food: "food",
  hotel: "bed", farmer_meeting: "account-group", other: "dots-horizontal",
};

export default function ClaimDetailScreen({ route, navigation }) {
  const { claimId } = route.params;
  const { user } = useAuth();
  const [claim, setClaim] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchClaim = async () => {
    try {
      const data = await getClaim(claimId);
      setClaim(data);
    } catch (e) {
      Alert.alert("Error", "Failed to load claim");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { fetchClaim(); }, [claimId]));

  const handleSubmit = async () => {
    Alert.alert("Submit Claim", "Are you sure you want to submit this claim for approval?", [
      { text: "Cancel" },
      {
        text: "Submit",
        style: "default",
        onPress: async () => {
          setActionLoading(true);
          try {
            await submitClaim(claimId);
            fetchClaim();
          } catch (e) {
            Alert.alert("Error", e.response?.data?.detail || "Failed to submit");
          } finally {
            setActionLoading(false);
          }
        },
      },
    ]);
  };

  const handleRecall = async () => {
    Alert.alert("Recall Claim", "Pull back this claim for editing?", [
      { text: "Cancel" },
      {
        text: "Recall",
        onPress: async () => {
          setActionLoading(true);
          try {
            await recallClaim(claimId);
            fetchClaim();
          } catch (e) {
            Alert.alert("Error", e.response?.data?.detail || "Failed to recall");
          } finally {
            setActionLoading(false);
          }
        },
      },
    ]);
  };

  const handleManagerAction = (action) => {
    Alert.prompt(
      action === "reject" ? "Reject Claim" : action === "approve" ? "Approve Claim" : "Request Info",
      "Add a comment (optional):",
      async (comment) => {
        setActionLoading(true);
        try {
          await claimAction(claimId, action, comment, action === "reject" ? comment : undefined);
          fetchClaim();
        } catch (e) {
          Alert.alert("Error", e.response?.data?.detail || "Action failed");
        } finally {
          setActionLoading(false);
        }
      },
      "plain-text",
    );
  };

  const handleDeleteBill = (bill) => {
    Alert.alert("Delete Bill", `Delete bill from ${bill.vendor_name || "this vendor"}?`, [
      { text: "Cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteBill(claimId, bill.id);
            fetchClaim();
          } catch (e) {
            Alert.alert("Error", "Failed to delete bill");
          }
        },
      },
    ]);
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={GREEN} /></View>;
  }

  if (!claim) return null;

  const canEdit = claim.status === "draft" || claim.status === "under_review";
  const isOwner = user?.id === claim.agronomist_id;
  const policyViolations = claim.policy_check?.violations || [];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchClaim(); }} tintColor={GREEN} />}
    >
      {/* Claim Header */}
      <View style={styles.headerCard}>
        <Text style={styles.monthTitle}>{MONTHS[claim.month]} {claim.year}</Text>
        <Text style={styles.claimId}>Claim #{claim.id}</Text>
        {claim.agronomist && (
          <Text style={styles.agronomistName}>{claim.agronomist.name} ({claim.agronomist.employee_id})</Text>
        )}
        <View style={styles.statusRow}>
          <StatusBadge status={claim.status} />
        </View>
      </View>

      {/* Policy Violations */}
      {policyViolations.length > 0 && (
        <View style={styles.alertBox}>
          <MaterialCommunityIcons name="alert-circle" size={20} color="#c62828" />
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.alertTitle}>Policy Violations</Text>
            {policyViolations.map((v, i) => <Text key={i} style={styles.alertText}>• {v}</Text>)}
          </View>
        </View>
      )}

      {/* Totals */}
      <View style={styles.totalsCard}>
        <Text style={styles.sectionTitle}>Expense Summary</Text>
        <TotalRow label="TA – Own Vehicle" amount={claim.total_ta_own} />
        <TotalRow label="TA – Hired Vehicle" amount={claim.total_ta_hired} />
        <TotalRow label="Food / DA" amount={claim.total_food} />
        <TotalRow label="Hotel" amount={claim.total_hotel} />
        <TotalRow label="Farmer Meeting" amount={claim.total_farmer_meeting} />
        <TotalRow label="Other" amount={claim.total_other} />
        <View style={styles.totalDivider} />
        <TotalRow label="Grand Total" amount={claim.total_amount} bold />
      </View>

      {/* Bills */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Bills ({claim.bill_items?.length || 0})</Text>
          {isOwner && canEdit && (
            <TouchableOpacity
              onPress={() => navigation.navigate("ScanBill", { claimId })}
              style={styles.addBtn}
            >
              <MaterialCommunityIcons name="camera-plus" size={18} color={GREEN} />
              <Text style={styles.addBtnText}>Add Bill</Text>
            </TouchableOpacity>
          )}
        </View>

        {(claim.bill_items || []).map((bill) => (
          <View key={bill.id} style={[styles.billCard, bill.is_flagged && styles.billFlagged]}>
            <MaterialCommunityIcons
              name={CAT_ICONS[bill.category] || "receipt"}
              size={28}
              color={bill.is_flagged ? "#d32f2f" : GREEN}
            />
            <View style={styles.billInfo}>
              <Text style={styles.billVendor}>{bill.vendor_name || "Unknown Vendor"}</Text>
              <Text style={styles.billMeta}>
                {bill.category?.toUpperCase()} · {bill.bill_date || "No date"}
              </Text>
              {bill.purpose && <Text style={styles.billPurpose}>{bill.purpose}</Text>}
              {bill.flag_reason && <Text style={styles.billFlag}>⚠ {bill.flag_reason}</Text>}
            </View>
            <View style={styles.billRight}>
              <Text style={styles.billAmt}>₹{bill.amount.toLocaleString("en-IN")}</Text>
              {isOwner && canEdit && (
                <TouchableOpacity onPress={() => handleDeleteBill(bill)}>
                  <MaterialCommunityIcons name="trash-can-outline" size={20} color="#d32f2f" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}
      </View>

      {/* Rejection Reason */}
      {claim.rejection_reason && (
        <View style={styles.rejectionBox}>
          <Text style={styles.rejectionTitle}>Rejection Reason</Text>
          <Text style={styles.rejectionText}>{claim.rejection_reason}</Text>
        </View>
      )}

      {/* Actions */}
      <View style={styles.actions}>
        {isOwner && claim.status === "draft" && (
          <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={actionLoading}>
            {actionLoading ? <ActivityIndicator color="#fff" /> : (
              <>
                <MaterialCommunityIcons name="send" size={20} color="#fff" />
                <Text style={styles.actionBtnText}>Submit for Approval</Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {isOwner && (claim.status === "submitted" || claim.status === "under_review") && (
          <TouchableOpacity style={styles.recallBtn} onPress={handleRecall} disabled={actionLoading}>
            <MaterialCommunityIcons name="undo" size={20} color="#333" />
            <Text style={[styles.actionBtnText, { color: "#333" }]}>Recall</Text>
          </TouchableOpacity>
        )}

        {isManager(user) && (claim.status === "submitted" || claim.status === "under_review") && (
          <>
            <TouchableOpacity style={styles.approveBtn} onPress={() => handleManagerAction("approve")} disabled={actionLoading}>
              <MaterialCommunityIcons name="check" size={20} color="#fff" />
              <Text style={styles.actionBtnText}>Approve</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.rejectBtn} onPress={() => handleManagerAction("reject")} disabled={actionLoading}>
              <MaterialCommunityIcons name="close" size={20} color="#fff" />
              <Text style={styles.actionBtnText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.infoBtn} onPress={() => handleManagerAction("request_info")} disabled={actionLoading}>
              <MaterialCommunityIcons name="information" size={20} color="#fff" />
              <Text style={styles.actionBtnText}>Request Info</Text>
            </TouchableOpacity>
          </>
        )}

        {isFinance(user) && claim.status === "approved" && (
          <TouchableOpacity style={styles.paidBtn} onPress={() => handleManagerAction("mark_paid")} disabled={actionLoading}>
            <MaterialCommunityIcons name="bank-check" size={20} color="#fff" />
            <Text style={styles.actionBtnText}>Mark as Paid</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

function StatusBadge({ status }) {
  const colors = {
    draft: "#9e9e9e", submitted: "#1976d2", under_review: "#f57c00",
    approved: "#388e3c", rejected: "#d32f2f", paid: "#7b1fa2",
  };
  return (
    <View style={[styles.statusBadge, { backgroundColor: colors[status] || "#999" }]}>
      <Text style={styles.statusText}>{status?.toUpperCase()}</Text>
    </View>
  );
}

function TotalRow({ label, amount, bold }) {
  return (
    <View style={styles.totalRow}>
      <Text style={[styles.totalLabel, bold && styles.totalBold]}>{label}</Text>
      <Text style={[styles.totalAmt, bold && styles.totalBold]}>
        ₹{(amount || 0).toLocaleString("en-IN")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f5f5" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  headerCard: { backgroundColor: GREEN, padding: 20, paddingTop: 24 },
  monthTitle: { fontSize: 24, fontWeight: "bold", color: "#fff" },
  claimId: { color: "#c8e6c9", fontSize: 13, marginTop: 2 },
  agronomistName: { color: "#fff", fontSize: 14, marginTop: 4, fontWeight: "600" },
  statusRow: { marginTop: 10 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  statusText: { color: "#fff", fontWeight: "bold", fontSize: 12 },
  alertBox: {
    flexDirection: "row", backgroundColor: "#ffebee", margin: 12,
    borderRadius: 10, padding: 12, borderLeftWidth: 3, borderLeftColor: "#c62828",
  },
  alertTitle: { fontWeight: "bold", color: "#c62828", marginBottom: 4 },
  alertText: { color: "#c62828", fontSize: 12 },
  totalsCard: { backgroundColor: "#fff", margin: 12, borderRadius: 12, padding: 16 },
  section: { marginHorizontal: 12, marginBottom: 4 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  sectionTitle: { fontSize: 15, fontWeight: "bold", color: "#333", marginBottom: 8 },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  addBtnText: { color: GREEN, fontWeight: "600", fontSize: 13 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  totalLabel: { color: "#555", fontSize: 13 },
  totalAmt: { color: "#333", fontSize: 13 },
  totalBold: { fontWeight: "bold", color: "#111", fontSize: 14 },
  totalDivider: { borderTopWidth: 1, borderTopColor: "#eee", marginVertical: 6 },
  billCard: {
    backgroundColor: "#fff", borderRadius: 10, padding: 12,
    flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 8,
  },
  billFlagged: { borderLeftWidth: 3, borderLeftColor: "#d32f2f" },
  billInfo: { flex: 1 },
  billVendor: { fontWeight: "bold", color: "#222", fontSize: 14 },
  billMeta: { color: "#888", fontSize: 11, marginTop: 2 },
  billPurpose: { color: "#555", fontSize: 12, marginTop: 2 },
  billFlag: { color: "#d32f2f", fontSize: 11, marginTop: 2 },
  billRight: { alignItems: "flex-end", gap: 6 },
  billAmt: { fontWeight: "bold", color: "#333", fontSize: 15 },
  rejectionBox: {
    backgroundColor: "#ffebee", margin: 12, borderRadius: 10,
    padding: 14, borderLeftWidth: 3, borderLeftColor: "#d32f2f",
  },
  rejectionTitle: { fontWeight: "bold", color: "#c62828", marginBottom: 4 },
  rejectionText: { color: "#d32f2f", fontSize: 13 },
  actions: { margin: 12, gap: 8 },
  submitBtn: {
    backgroundColor: GREEN, borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  recallBtn: {
    backgroundColor: "#f5f5f5", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#ddd",
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  approveBtn: {
    backgroundColor: "#388e3c", borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  rejectBtn: {
    backgroundColor: "#d32f2f", borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  infoBtn: {
    backgroundColor: "#f57c00", borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  paidBtn: {
    backgroundColor: "#7b1fa2", borderRadius: 12, padding: 14,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  actionBtnText: { color: "#fff", fontWeight: "bold", fontSize: 15 },
});
