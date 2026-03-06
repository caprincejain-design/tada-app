import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Change this to your server's IP/domain in production
export const API_BASE_URL = "http://21.0.0.128:8000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000, // 60s for OCR requests
});

// Attach JWT token to every request
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auto-logout on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      await AsyncStorage.multiRemove(["access_token", "user"]);
    }
    return Promise.reject(error);
  }
);

// ─── Auth ──────────────────────────────────────────────────────────────────

export const login = async (email, password) => {
  const res = await api.post("/api/auth/login", { email, password });
  await AsyncStorage.setItem("access_token", res.data.access_token);
  await AsyncStorage.setItem("user", JSON.stringify(res.data.user));
  return res.data;
};

export const logout = async () => {
  await AsyncStorage.multiRemove(["access_token", "user"]);
};

export const getStoredUser = async () => {
  const userStr = await AsyncStorage.getItem("user");
  return userStr ? JSON.parse(userStr) : null;
};

// ─── Users ─────────────────────────────────────────────────────────────────

export const getMe = () => api.get("/api/auth/me").then((r) => r.data);

export const listUsers = () => api.get("/api/users").then((r) => r.data);

export const createUser = (data) =>
  api.post("/api/users", data).then((r) => r.data);

export const updateUser = (userId, data) =>
  api.put(`/api/users/${userId}`, data).then((r) => r.data);

// ─── Claims ────────────────────────────────────────────────────────────────

export const listClaims = (params = {}) =>
  api.get("/api/claims", { params }).then((r) => r.data);

export const getClaim = (claimId) =>
  api.get(`/api/claims/${claimId}`).then((r) => r.data);

export const createClaim = (month, year) =>
  api.post("/api/claims", { month, year }).then((r) => r.data);

export const submitClaim = (claimId) =>
  api.post(`/api/claims/${claimId}/submit`).then((r) => r.data);

export const recallClaim = (claimId) =>
  api.post(`/api/claims/${claimId}/recall`).then((r) => r.data);

export const claimAction = (claimId, action, comment, rejectionReason) =>
  api
    .post(`/api/claims/${claimId}/action`, {
      action,
      comment,
      rejection_reason: rejectionReason,
    })
    .then((r) => r.data);

export const getApprovalLogs = (claimId) =>
  api.get(`/api/claims/${claimId}/logs`).then((r) => r.data);

// ─── Bills ─────────────────────────────────────────────────────────────────

export const scanBill = async (claimId, imageUri, fileName) => {
  const formData = new FormData();
  formData.append("file", {
    uri: imageUri,
    type: "image/jpeg",
    name: fileName || "bill.jpg",
  });

  const res = await api.post(`/api/claims/${claimId}/bills/scan`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
};

export const addBill = async (claimId, billData, imageUri, fileName) => {
  const formData = new FormData();

  if (imageUri) {
    formData.append("file", {
      uri: imageUri,
      type: "image/jpeg",
      name: fileName || "bill.jpg",
    });
  }

  Object.entries(billData).forEach(([key, value]) => {
    if (value !== null && value !== undefined) {
      formData.append(key, String(value));
    }
  });

  const res = await api.post(`/api/claims/${claimId}/bills`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
};

export const updateBill = (claimId, billId, data) =>
  api.put(`/api/claims/${claimId}/bills/${billId}`, data).then((r) => r.data);

export const deleteBill = (claimId, billId) =>
  api.delete(`/api/claims/${claimId}/bills/${billId}`);

export const getBillImageUrl = (claimId, billId) =>
  `${API_BASE_URL}/api/claims/${claimId}/bills/${billId}/image`;

// ─── Policies ──────────────────────────────────────────────────────────────

export const listPolicies = () => api.get("/api/policies").then((r) => r.data);

export const createPolicy = (data) =>
  api.post("/api/policies", data).then((r) => r.data);

export const updatePolicy = (policyId, data) =>
  api.put(`/api/policies/${policyId}`, data).then((r) => r.data);

export const deletePolicy = (policyId) =>
  api.delete(`/api/policies/${policyId}`);

// ─── Reports ───────────────────────────────────────────────────────────────

export const getSummary = (params = {}) =>
  api.get("/api/reports/summary", { params }).then((r) => r.data);

export const getClaimsReport = (params = {}) =>
  api.get("/api/reports/claims", { params }).then((r) => r.data);

export default api;
